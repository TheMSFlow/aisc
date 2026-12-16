#!/usr/bin/env node
/**
 * dashboard.mjs -- the Awakening control: one focused view per blog post.
 *
 *     npm run dashboard        then open http://localhost:3010
 *
 * The screen is in scripts/control/; this file reads the repo and serves it.
 *
 * Reads   agent-guides/blog/TOPIC_LEDGER.md      published + pipeline rows
 *         agent-guides/blog/DISTRIBUTION_LOG.md  queue, asset state, cover headlines
 *         content/awakening/*.mdx                frontmatter, body, internal links
 *         content/sources/<slug>/                editorial sources on disk
 *         content/social/<folder>/               built deliverables on disk
 *
 * Writes  agent-guides/blog/DISTRIBUTION_LOG.md  ONLY the platform cells of the
 *                                                queue table, when a post is recorded
 *         content/desk/<slug>/                   notes, videos, thoughts (store.mjs)
 *
 * The files stay the source of truth. Nothing is cached: every request
 * re-reads from disk.
 *
 * LOCAL ONLY. No network calls, no external assets, nothing uploaded.
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import matter from "gray-matter";
import { controlList, controlOverview, controlPost } from "./control/view.mjs";
import { bank, changeIdea, changePiece } from "./control/bank.mjs";
import { month as boardMonth, changeSlot } from "./control/board.mjs";
import { changeFind } from "./control/news.mjs";
import { change as changeNote, changeVideo, changeThought } from "./control/store.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.DASHBOARD_PORT || 3010);
// The local Next site (`npm run dev`). Preview links point here; drafts render in dev.
const SITE_URL = "http://localhost:3003";
// The production site. Live links in the asset drawer point here.
const LIVE_URL = "https://aistakeholderchallenge.com";

const LEDGER = path.join(ROOT, "agent-guides/blog/TOPIC_LEDGER.md");
// AWAKENING_DISTLOG points the walk test at a copy of the log.
const DISTLOG = process.env.AWAKENING_DISTLOG || path.join(ROOT, "agent-guides/blog/DISTRIBUTION_LOG.md");
const POSTS_DIR = path.join(ROOT, "content/awakening");
const SOURCES_DIR = path.join(ROOT, "content/sources");
const SOCIAL_DIR = path.join(ROOT, "content/social");

const PLATFORMS = [
  { key: "LinkedIn", short: "LI", label: "LinkedIn" },
  { key: "Instagram", short: "IG", label: "Instagram" },
  { key: "YouTube", short: "YT", label: "YouTube" },
];

// The platform that sets the pace for the Overview's "Post next" card.
// LinkedIn production runs ahead of the others, so once a row is ticked on
// LinkedIn the card moves on even if Instagram and YouTube are still pending.
const PACE_PLATFORM = PLATFORMS.find((p) => p.key === "LinkedIn");

const THEME_LABEL = {
  "ai-clarity": "AI Clarity",
  "ai-readiness": "AI Readiness",
  "ai-fluency": "AI Fluency",
  "ai-value": "AI Value",
  "ai-governance": "AI Governance",
  "ai-leadership": "AI Leadership",
};

const INDUSTRY_LABEL = {
  business: "Business",
  faith: "Faith",
  government: "Government",
  creators: "Creators",
  healthcare: "Healthcare",
  education: "Education",
  nonprofit: "Nonprofit",
  finance: "Finance",
};

const AUDIENCE_LABEL = {
  chiefs: "Chiefs",
  "leaders-of-leaders": "Leaders of Leaders",
  "emerging-leaders": "Emerging Leaders",
};

/* ------------------------------------------------------------------ utils */

const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "");
const today = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const daysBetween = (a, b) =>
  Math.round((new Date(b) - new Date(a)) / 86400000);

/** Split a markdown table row into trimmed cells. */
const cells = (line) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());

const isDivider = (line) => /^\|[\s|:-]+\|$/.test(line.trim());
const unTick = (s) => String(s).replace(/`/g, "").trim();

/** Every markdown table under a `## Heading`, as arrays of raw lines. */
function tablesUnder(md, heading) {
  const lines = md.split("\n");
  const start = lines.findIndex(
    (l) => l.trim().toLowerCase() === `## ${heading}`.toLowerCase(),
  );
  if (start === -1) return [];
  const out = [];
  let buf = [];
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i];
    if (/^##\s/.test(l)) break;
    if (l.trim().startsWith("|")) {
      buf.push({ line: l, index: i });
    } else if (buf.length) {
      out.push(buf);
      buf = [];
    }
  }
  if (buf.length) out.push(buf);
  return out.filter((t) => t.length >= 2);
}

/** Turn a raw table into { header, rows: [{cells, index}] }. */
function parseTable(raw) {
  if (!raw || !raw.length) return null;
  const header = cells(raw[0].line);
  const rows = raw
    .slice(1)
    .filter((r) => !isDivider(r.line))
    .map((r) => ({ cells: cells(r.line), index: r.index }));
  return { header, rows, firstIndex: raw[0].index };
}

/* ------------------------------------------------- one-time log migration */

/**
 * The queue table shipped with LinkedIn and Instagram columns only. Tracking
 * YouTube posts needs a column to write into, so add one if it is missing.
 * Idempotent: runs at boot, does nothing once the column exists.
 */
function ensureYouTubeColumn() {
  const md = read(DISTLOG);
  if (!md) return false;
  const raw = tablesUnder(md, "Queue")[0];
  const table = parseTable(raw);
  if (!table || table.header.includes("YouTube")) return false;

  const lines = md.split("\n");
  for (const r of raw) {
    const line = lines[r.index];
    if (isDivider(line)) {
      lines[r.index] = line.replace(/\|\s*$/, "|------|");
    } else if (r.index === raw[0].index) {
      lines[r.index] = line.replace(/\|\s*$/, "| YouTube |");
    } else {
      lines[r.index] = line.replace(/\|\s*$/, "| — |");
    }
  }
  fs.writeFileSync(DISTLOG, lines.join("\n"), "utf8");
  return true;
}

/* ---------------------------------------------------------------- loaders */

function loadPosts() {
  if (!fs.existsSync(POSTS_DIR)) return [];
  return fs
    .readdirSync(POSTS_DIR)
    .filter((f) => f.endsWith(".mdx") || f.endsWith(".md"))
    .map((file) => {
      const slug = file.replace(/\.mdx?$/, "");
      const { data, content } = matter(read(path.join(POSTS_DIR, file)));
      const links = [
        ...new Set(
          [...content.matchAll(/\]\(\/awakening\/([a-z0-9-]+)\)/g)].map(
            (m) => m[1],
          ),
        ),
      ].filter((s) => s !== slug);
      return {
        slug: data.slug || slug,
        file,
        title: data.title || slug,
        description: data.description || "",
        date: data.date || "",
        updated: data.updated || "",
        theme: data.theme || "",
        cover: data.cover || "",
        type: data.type || "",
        audiences: data.audiences || [],
        industries: data.industries || [],
        tags: data.tags || [],
        featured: !!data.featured,
        draft: data.draft !== false,
        words: content.trim().split(/\s+/).filter(Boolean).length,
        outbound: links,
      };
    })
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

function loadLedger() {
  const md = read(LEDGER);
  const pub = parseTable(tablesUnder(md, "Published")[0]);
  const pipe = parseTable(tablesUnder(md, "Pipeline (reserved)")[0]);
  const map = {};
  const take = (table, status) => {
    if (!table) return;
    for (const r of table.rows) {
      const slug = unTick(r.cells[0]);
      if (!slug) continue;
      map[slug] = {
        query: r.cells[1] || "",
        angle: r.cells[2] || "",
        ledgerStatus: status,
        banked: status === "pipeline" ? r.cells[7] || "" : "",
      };
    }
  };
  take(pub, "published");
  take(pipe, "pipeline");
  return map;
}

function loadQueue() {
  const md = read(DISTLOG);
  const table = parseTable(tablesUnder(md, "Queue")[0]);
  if (!table) return { header: [], rows: [] };
  const col = (name) => table.header.indexOf(name);
  const rows = table.rows
    .filter((r) => /^\d+$/.test(r.cells[0]))
    .map((r) => {
      const get = (name) => {
        const i = col(name);
        return i === -1 ? "—" : r.cells[i] || "—";
      };
      const posts = {};
      for (const p of PLATFORMS) posts[p.key] = get(p.key);
      return {
        n: Number(r.cells[0]),
        slug: unTick(r.cells[col("Briefing")]),
        cover: get("Cover"),
        script: get("Script"),
        notes: get("Session notes"),
        video: get("Video"),
        coverImg: get("Cover img"),
        infographic: get("Infographic"),
        posts,
        lineIndex: r.index,
      };
    });
  return { header: table.header, rows };
}

function loadHeadlines() {
  const md = read(DISTLOG);
  const table = parseTable(tablesUnder(md, "Cover headlines")[0]);
  const map = {};
  if (!table) return map;
  for (const r of table.rows) {
    const slug = unTick(r.cells[1]);
    if (!slug) continue;
    map[slug] = {
      headline: r.cells[2] || "",
      subhead: r.cells[3] && r.cells[3] !== "none" ? r.cells[3] : "",
    };
  }
  return map;
}

/** What actually exists on disk, per slug. */
function loadDisk(posts) {
  const sources = {};
  const social = {};
  if (fs.existsSync(SOURCES_DIR)) {
    for (const dir of fs.readdirSync(SOURCES_DIR)) {
      const p = path.join(SOURCES_DIR, dir);
      if (fs.statSync(p).isDirectory()) sources[dir] = listFiles(p);
    }
  }
  const byFolder = {};
  if (fs.existsSync(SOCIAL_DIR)) {
    for (const dir of fs.readdirSync(SOCIAL_DIR)) {
      const p = path.join(SOCIAL_DIR, dir);
      if (dir.startsWith("_")) continue;
      if (fs.statSync(p).isDirectory()) byFolder[dir] = listFiles(p);
    }
  }
  for (const post of posts) {
    const folder = Object.keys(byFolder).find((d) => d.endsWith(`_${post.slug}`));
    const files = folder ? byFolder[folder] : [];
    social[post.slug] = {
      folder: folder || null,
      files,
      has: {
        cover: files.some((f) => f.includes("_COVER_")),
        script: files.some((f) => f.includes("_SCRIPT_")),
        infographic: files.some((f) => f.includes("_INFOGRAPHIC_")),
        notes: files.some((f) => f.includes("_SESSION-NOTES_")),
      },
    };
  }
  return { sources, social };
}


/* ----------------------------------------------------------------- assets */

/** Real files only: Word and PowerPoint leave ~$ lock files behind. */
function listFiles(dir) {
  return fs
    .readdirSync(dir)
    .filter((f) => !f.startsWith("~$") && !f.startsWith("."));
}

function socialFolder(slug) {
  if (!fs.existsSync(SOCIAL_DIR)) return null;
  return (
    fs
      .readdirSync(SOCIAL_DIR)
      .find((d) => !d.startsWith("_") && d.endsWith(`_${slug}`)) || null
  );
}

const MIME = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".pdf": "application/pdf",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

const ASSET_KIND = (name) =>
  name.includes("_COVER_")
    ? "cover"
    : name.includes("_INFOGRAPHIC_")
      ? "infographic"
      : name.includes("_SCRIPT_")
        ? "script"
        : name.includes("_SESSION-NOTES_")
          ? "notes"
          : "other";

/** Resolve a request to a real file inside content/social/<folder>/. */
function resolveAsset(slug, name) {
  const folder = socialFolder(slug);
  if (!folder) return null;
  const safe = path.basename(String(name));
  const full = path.join(SOCIAL_DIR, folder, safe);
  const base = path.join(SOCIAL_DIR, folder);
  if (!full.startsWith(base) || !fs.existsSync(full)) return null;
  return full;
}

/** Everything the drawer needs for one briefing. */
function assetsFor(slug) {
  const folder = socialFolder(slug);
  const files = folder
    ? listFiles(path.join(SOCIAL_DIR, folder)).map((name) => {
        const full = path.join(SOCIAL_DIR, folder, name);
        return {
          name,
          kind: ASSET_KIND(name),
          ext: path.extname(name).toLowerCase(),
          size: fs.statSync(full).size,
        };
      })
    : [];
  const srcDir = path.join(SOURCES_DIR, slug);
  const readJSON = (f) => {
    try {
      const raw = read(path.join(srcDir, f));
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  // Only a published briefing has a live URL; a draft's link is a 404.
  const post = loadPosts().find((p) => p.slug === slug);
  return {
    slug,
    folder,
    files,
    live: post && !post.draft ? `${LIVE_URL}/awakening/${encodeURIComponent(slug)}` : null,
    script: read(path.join(srcDir, "script.md")) || null,
    notes: readJSON("session-notes.json"),
    infographic: readJSON("infographic.json"),
  };
}

/* -------------------------------------------------------------- derivation */

const isDone = (cell) => /^✓/.test(String(cell).trim());
const isNA = (cell) => String(cell).trim().toLowerCase() === "n/a";
const isPosted = (cell) => /\d{4}-\d{2}-\d{2}/.test(String(cell));

/**
 * The five production gates, in the order SOCIAL_GUIDE fixes them.
 *
 * Video is deliberately NOT here. It is Michael's recording step, not part of
 * the asset chain the two gates govern, and a briefing can go to LinkedIn on
 * its infographic alone. Treating it as a gate marked every row blocked and
 * disabled every tick, which is the opposite of what this tool is for.
 */
function spine(row, post, headline) {
  return [
    { key: "published", label: "Published", done: post ? !post.draft : false },
    { key: "headline", label: "Headline", done: !!headline },
    { key: "cover", label: "Cover", done: isDone(row.coverImg) },
    {
      key: "infographic",
      label: "Infographic",
      done: isDone(row.infographic) || isNA(row.infographic),
      na: isNA(row.infographic),
    },
    { key: "notes", label: "Session notes", done: isDone(row.notes) },
  ];
}

/** Mon / Wed / Fri slots between two dates, exclusive of the start. */
function slotsBetween(from, to) {
  const out = [];
  const d = new Date(from);
  const end = new Date(to);
  d.setDate(d.getDate() + 1);
  while (d <= end) {
    const day = d.getDay();
    if (day === 1 || day === 3 || day === 5) {
      out.push(d.toISOString().slice(0, 10));
    }
    d.setDate(d.getDate() + 1);
  }
  return out;
}

function build() {
  const posts = loadPosts();
  const ledger = loadLedger();
  const queue = loadQueue();
  const headlines = loadHeadlines();
  const disk = loadDisk(posts);
  const now = today();

  const bySlug = Object.fromEntries(posts.map((p) => [p.slug, p]));
  const published = posts.filter((p) => !p.draft);
  const banked = posts.filter((p) => p.draft);

  // inbound link counts, computed from the posts themselves
  const inbound = {};
  for (const p of posts) inbound[p.slug] = [];
  for (const p of posts) {
    for (const t of p.outbound) if (inbound[t]) inbound[t].push(p.slug);
  }

  // staleness: days since a theme / industry / audience last shipped
  const lastOut = { theme: {}, industry: {}, audience: {}, cover: {} };
  for (const p of published) {
    const put = (bucket, key) => {
      if (!key) return;
      if (!lastOut[bucket][key] || lastOut[bucket][key] < p.date)
        lastOut[bucket][key] = p.date;
    };
    put("theme", p.theme);
    put("cover", p.cover);
    for (const i of p.industries) put("industry", i);
    for (const a of p.audiences) put("audience", a);
  }

  // drip health
  const lastPublish = published.length ? published[0].date : null;
  const missed = lastPublish ? slotsBetween(lastPublish, now) : [];

  // per-row assembly
  const rows = queue.rows.map((row) => {
    const post = bySlug[row.slug];
    const head = headlines[row.slug];
    const seg = spine(row, post, head);
    const blockedAt = seg.findIndex((s) => !s.done);
    const postedOn = PLATFORMS.filter((p) => isPosted(row.posts[p.key]));
    return {
      ...row,
      post,
      headline: head || null,
      ledger: ledger[row.slug] || {},
      spine: seg,
      blockedAt,
      complete: blockedAt === -1,
      postedCount: postedOn.length,
      disk: disk.social[row.slug] || { folder: null, files: [], has: {} },
      inbound: (inbound[row.slug] || []).length,
    };
  });

  // drift: what the log claims versus what is on disk, plus rule violations
  const drift = [];
  const flag = (level, title, detail) => drift.push({ level, title, detail });

  for (const r of rows) {
    if (!r.post) {
      flag("high", `Queue row ${r.n} has no briefing`, `No MDX file for \`${r.slug}\`.`);
      continue;
    }
    if (r.post.draft) {
      flag(
        "high",
        `Row ${r.n} is in the queue but still a draft`,
        `\`${r.slug}\` has draft: true. Rule 1: never distribute a draft, the link is a 404.`,
      );
    }
    const pairs = [
      ["cover", r.coverImg, "Cover img"],
      ["infographic", r.infographic, "Infographic"],
      ["notes", r.notes, "Session notes"],
    ];
    for (const [key, cell, label] of pairs) {
      if (isNA(cell)) continue;
      const onDisk = !!r.disk.has[key];
      if (isDone(cell) && !onDisk) {
        flag(
          "high",
          `Row ${r.n}: ${label} marked built, file missing`,
          `The log says \`${cell}\` but no matching file is in ${r.disk.folder ? `content/social/${r.disk.folder}/` : "any content/social folder"}.`,
        );
      } else if (!isDone(cell) && onDisk) {
        flag(
          "low",
          `Row ${r.n}: ${label} exists on disk, log says ${cell}`,
          `The file is built. The log has not caught up.`,
        );
      }
    }
    if (isDone(r.coverImg) && !r.headline) {
      flag(
        "med",
        `Row ${r.n}: cover built, headline not recorded`,
        `Rule 7: the headline lives nowhere but inside the JPEG unless it is written down.`,
      );
    }
    for (const p of PLATFORMS) {
      if (isPosted(r.posts[p.key]) && r.post.draft) {
        flag(
          "high",
          `Row ${r.n} posted to ${p.label} while unpublished`,
          `That link is a 404.`,
        );
      }
    }
  }
  for (const p of published) {
    if (!rows.some((r) => r.slug === p.slug)) {
      flag(
        "med",
        `${p.slug} is published but not in the queue`,
        `Rule 4: a new publish appends a row the same day.`,
      );
    }
    if ((inbound[p.slug] || []).length === 0) {
      flag(
        "med",
        `${p.slug} is an orphan`,
        `Zero inbound links. The orphan rule says every briefing needs at least one.`,
      );
    }
    if (p.outbound.length < 2) {
      flag(
        "low",
        `${p.slug} has ${p.outbound.length} outbound link${p.outbound.length === 1 ? "" : "s"}`,
        `Every briefing should link to 2 or more siblings.`,
      );
    }
  }

  const order = { high: 0, med: 1, low: 2 };
  drift.sort((a, b) => order[a.level] - order[b.level]);

  // what to do next: the first row that is blocked, in queue order
  const blocked = rows.filter((r) => !r.complete);
  const readyToPost = rows.filter(
    (r) => r.complete && !isPosted(r.posts[PACE_PLATFORM.key]),
  );

  // next to publish: banked drafts scored on how stale their ground is
  const staleScore = (p) => {
    const age = (bucket, key) => {
      const d = lastOut[bucket][key];
      return d ? daysBetween(d, now) : 999;
    };
    const ind = Math.max(...p.industries.map((i) => age("industry", i)), 0);
    return age("theme", p.theme) + ind;
  };
  const nextUp = [...banked]
    .map((p) => ({
      post: p,
      score: staleScore(p),
      inbound: (inbound[p.slug] || []).length,
      themeAge: lastOut.theme[p.theme]
        ? daysBetween(lastOut.theme[p.theme], now)
        : null,
      industryAge: Math.max(
        ...p.industries.map((i) =>
          lastOut.industry[i] ? daysBetween(lastOut.industry[i], now) : 999,
        ),
      ),
    }))
    .sort((a, b) => b.score - a.score);

  return {
    now,
    posts,
    published,
    banked,
    rows,
    inbound,
    lastOut,
    lastPublish,
    missed,
    drift,
    blocked,
    readyToPost,
    nextUp,
    ledger,
    headlines,
    disk,
    queueHeader: queue.header,
  };
}

/* ----------------------------------------------------------- write-back */

/**
 * Write one platform cell of the queue table. Everything else in the file is
 * preserved byte for byte: only the target line is rebuilt.
 */
function writeQueueCell({ n, platform, date, url, clear }) {
  const md = read(DISTLOG);
  const raw = tablesUnder(md, "Queue")[0];
  const table = parseTable(raw);
  if (!table) throw new Error("Queue table not found in DISTRIBUTION_LOG.md");

  const colIndex = table.header.indexOf(platform);
  if (colIndex === -1) throw new Error(`No "${platform}" column in the queue table`);

  const row = table.rows.find((r) => Number(r.cells[0]) === Number(n));
  if (!row) throw new Error(`No queue row ${n}`);

  const value = clear
    ? "—"
    : url
      ? `${date} · ${url}`
      : String(date);

  const next = [...row.cells];
  next[colIndex] = value;

  const lines = md.split("\n");
  lines[row.index] = `| ${next.join(" | ")} |`;
  const out = lines.join("\n");

  // verify before committing: same row count, and the cell reads back
  const check = parseTable(tablesUnder(out, "Queue")[0]);
  if (!check || check.rows.length !== table.rows.length) {
    throw new Error("Refusing to write: the queue table would change shape");
  }
  const checkRow = check.rows.find((r) => Number(r.cells[0]) === Number(n));
  if (!checkRow || checkRow.cells[colIndex] !== value) {
    throw new Error("Refusing to write: verification read-back failed");
  }

  fs.writeFileSync(DISTLOG, out, "utf8");
  return value;
}

/* ---------------------------------------------------------------- server */

function json(res, code, body) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  // Writes come only from this page. Another site open in the same browser can
  // reach localhost, and notes are later read by an agent.
  if (req.method === "POST") {
    const own = [`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`];
    const json_ = String(req.headers["content-type"] || "").startsWith("application/json");
    if (!json_ || (req.headers.origin && !own.includes(req.headers.origin))) {
      return json(res, 403, { ok: false, error: "Refused" });
    }
  }

  if (req.method === "POST" && ["/api/control/note", "/api/control/video", "/api/control/thought"].includes(req.url)) {
    let body = "";
    req.on("data", (c) => {
      body += c;
      if (body.length > 1e5) req.destroy();
    });
    req.on("end", () => {
      try {
        const { slug, ...what } = JSON.parse(body || "{}");
        if (!loadPosts().some((p) => p.slug === slug)) throw new Error("No such post");
        let made = {};
        if (req.url === "/api/control/video") {
          changeVideo(slug, what);
        } else if (req.url === "/api/control/thought") {
          made = changeThought(slug, what); // drafts are added from the command line only
        } else {
          // Answering is the agent's, from the command line.
          if (what.action === "answer") throw new Error("Unknown action");
          changeNote(slug, what);
        }
        json(res, 200, { ok: true, ...made });
      } catch (e) {
        json(res, 400, { ok: false, error: e.message });
      }
    });
    return;
  }

  // The LinkedIn idea bank: his ideas, and every piece of content outside the blog.
  if (req.method === "POST" && ["/api/linkedin/idea", "/api/linkedin/piece", "/api/linkedin/slot", "/api/linkedin/news"].includes(req.url)) {
    let body = "";
    req.on("data", (c) => {
      body += c;
      if (body.length > 1e6) req.destroy();
    });
    req.on("end", () => {
      try {
        const what = JSON.parse(body || "{}");
        const made =
          req.url === "/api/linkedin/idea"
            ? changeIdea(what)
            : req.url === "/api/linkedin/slot"
              ? changeSlot(what)
              : req.url === "/api/linkedin/news"
                ? changeFind(what)
                : changePiece(what);
        json(res, 200, { ok: true, ...made });
      } catch (e) {
        json(res, 400, { ok: false, error: e.message });
      }
    });
    return;
  }

  // The month board: Wednesdays from the blog queue, what is not yet on LinkedIn.
  if (req.url.startsWith("/api/linkedin/board")) {
    try {
      const ym = new URL(req.url, "http://x").searchParams.get("month") || today().slice(0, 7);
      const state = build();
      const titles = Object.fromEntries(state.posts.map((p) => [p.slug, p.title]));
      const blog = state.rows.map((r) => {
        const cell = r.posts.LinkedIn || "—";
        const date = /\d{4}-\d{2}-\d{2}/.exec(cell)?.[0] || "";
        return { slug: r.slug, row: r.n, title: titles[r.slug] || r.slug, linkedin: date, link: /https?:\/\/\S+/.exec(cell)?.[0] || "" };
      });
      const b = bank();
      return json(res, 200, { ...boardMonth(ym, { blog, bank: b.items }), blog, bank: b.items.map(({ id, title, tab, project, part }) => ({ id, title, tab, project, part })) });
    } catch (e) {
      return json(res, 400, { error: e.message });
    }
  }

  if (req.url === "/api/linkedin/bank") {
    try {
      return json(res, 200, bank());
    } catch (e) {
      return json(res, 500, { error: e.message });
    }
  }

  if (req.method === "POST" && req.url === "/api/post") {
    let body = "";
    req.on("data", (c) => {
      body += c;
      if (body.length > 1e6) req.destroy();
    });
    req.on("end", () => {
      try {
        const { n, platform, date, url, clear } = JSON.parse(body || "{}");
        if (!PLATFORMS.some((p) => p.key === platform)) {
          return json(res, 400, { ok: false, error: `Unknown platform ${platform}` });
        }
        if (!clear && !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
          return json(res, 400, { ok: false, error: "Date must be YYYY-MM-DD" });
        }
        const value = writeQueueCell({ n, platform, date, url, clear });
        console.log(`  wrote row ${n} · ${platform} = ${value}`);
        json(res, 200, { ok: true, value });
      } catch (e) {
        json(res, 400, { ok: false, error: e.message });
      }
    });
    return;
  }

  if (req.method === "POST" && req.url === "/api/open") {
    let body = "";
    req.on("data", (c) => {
      body += c;
      if (body.length > 1e5) req.destroy();
    });
    req.on("end", () => {
      try {
        const { slug, name } = JSON.parse(body || "{}");
        const full = resolveAsset(slug, name);
        if (!full) return json(res, 404, { ok: false, error: "File not found" });
        // Local tool, opening the user's own file in its native app.
        if (process.platform === "win32") {
          spawn("cmd", ["/c", "start", "", full], { detached: true }).unref();
        } else {
          spawn(process.platform === "darwin" ? "open" : "xdg-open", [full], {
            detached: true,
          }).unref();
        }
        json(res, 200, { ok: true });
      } catch (e) {
        json(res, 400, { ok: false, error: e.message });
      }
    });
    return;
  }

  if (req.url.startsWith("/asset/")) {
    const parts = req.url.slice("/asset/".length).split("/");
    const slug = decodeURIComponent(parts[0] || "");
    const name = decodeURIComponent(parts.slice(1).join("/") || "");
    const full = resolveAsset(slug, name);
    if (!full) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      return res.end("Asset not found");
    }
    const type = MIME[path.extname(full).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, {
      "Content-Type": type,
      "Content-Length": fs.statSync(full).size,
      "Cache-Control": "no-cache",
    });
    return fs.createReadStream(full).pipe(res);
  }

  const CONTROL_FILES = {
    "/": ["index.html", "text/html"],
    "/control/app.css": ["app.css", "text/css"],
    "/control/app.js": ["app.js", "text/javascript"],
    "/linkedin": ["linkedin.html", "text/html"],
    "/control/linkedin.js": ["linkedin.js", "text/javascript"],
    "/control/board.js": ["board.js", "text/javascript"],
  };
  if (CONTROL_FILES[req.url]) {
    const [file, type] = CONTROL_FILES[req.url];
    res.writeHead(200, { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "no-cache" });
    return res.end(read(path.join(ROOT, "scripts/control", file)));
  }

  if (req.url === "/api/control/overview") {
    try {
      return json(res, 200, controlOverview(build(), {
        platforms: PLATFORMS,
        pace: PACE_PLATFORM,
        themes: THEME_LABEL,
        industries: INDUSTRY_LABEL,
        audiences: AUDIENCE_LABEL,
      }));
    } catch (e) {
      return json(res, 500, { error: e.message });
    }
  }

  if (req.url === "/api/control" || req.url.startsWith("/api/control/post?")) {
    try {
      const state = build();
      if (req.url === "/api/control") return json(res, 200, controlList(state, PLATFORMS));
      const slug = new URL(req.url, "http://localhost").searchParams.get("slug");
      if (!state.posts.some((p) => p.slug === slug)) {
        return json(res, 404, { error: "No such post" });
      }
      return json(res, 200, controlPost(state, slug, assetsFor(slug), {
        platforms: PLATFORMS,
        postsDir: POSTS_DIR,
        siteUrl: SITE_URL,
        themeLabel: THEME_LABEL,
      }));
    } catch (e) {
      return json(res, 500, { error: e.message });
    }
  }

  // The posts' own pictures, from public/awakening only.
  if (req.url.startsWith("/awakening/")) {
    const name = path.basename(decodeURIComponent(req.url.split("?")[0]));
    const full = path.join(ROOT, "public/awakening", name);
    const type = { ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp" }[path.extname(name).toLowerCase()];
    if (type && fs.existsSync(full)) {
      res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache" });
      return fs.createReadStream(full).pipe(res);
    }
  }

  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found");
});

const migrated = ensureYouTubeColumn();
server.listen(PORT, "127.0.0.1", () => {
  console.log(`\n  The Awakening · control`);
  if (migrated) console.log(`  Added a YouTube column to the queue table.`);
  console.log(`  http://localhost:${PORT}\n`);
  console.log(`  Reads TOPIC_LEDGER.md, DISTRIBUTION_LOG.md, content/.`);
  console.log(`  Recording a post writes back to DISTRIBUTION_LOG.md.`);
  console.log(`  Ctrl+C to stop.\n`);
});
