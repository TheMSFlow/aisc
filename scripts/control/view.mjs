/**
 * view.mjs -- the data behind the focused view: one blog post and everything
 * made from it. Plan: agent-guides/blog/CONTROL_PLAN.md (step 1).
 *
 * The only writing is what the founder records: notes, videos and thoughts (store.mjs). dashboard.mjs serves it and passes in what it already loads, so
 * the old pages and this view can never disagree about a post.
 */

import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { micromark } from "micromark";
import { gfm, gfmHtml } from "micromark-extension-gfm";
import * as store from "./store.mjs";

const done = (cell) => /^✓/.test(String(cell || "").trim());
const na = (cell) => String(cell || "").trim().toLowerCase() === "n/a";
const posted = (cell) => /\d{4}-\d{2}-\d{2}/.test(String(cell || ""));

/**
 * The production line, in the order the work happens. A queue row is the record;
 * a post with no row (a draft) is read from what is on disk.
 */
function lineFor(post, row, headline, disk, platforms, reviewed, videos) {
  const has = disk?.has || {};
  const asset = (cell, onDisk) =>
    na(cell) ? "na" : done(cell) || (!row && onDisk) ? "done" : "owed";
  const sharedOn = row ? platforms.filter((p) => posted(row.posts[p.key])) : [];
  const shared =
    sharedOn.length === platforms.length ? "done" : sharedOn.length ? "part" : "owed";

  const stops = [
    { key: "published", label: "Published", state: post.draft ? "owed" : "done", tab: "info" },
    // His review is shown on the line but never holds up the work after it.
    { key: "reviewed", label: "Reviewed", state: reviewed ? "done" : "owed", tab: "comments", aside: true },
    { key: "headline", label: "Headline", state: headline ? "done" : "owed", tab: "visuals" },
    { key: "cover", label: "Cover", state: asset(row?.coverImg, has.cover), tab: "visuals" },
    { key: "infographic", label: "Infographic", state: asset(row?.infographic, has.infographic), tab: "visuals" },
    { key: "notes", label: "Deck", state: asset(row?.notes, has.notes), tab: "notes" },
    ...["long", "short"].map((kind) => {
      const v = videos[kind];
      return {
        key: kind,
        label: kind === "long" ? "Long video" : "Short video",
        state: store.videoState(v),
        tab: "info",
        note: v.posts.length ? "posted" : v.edited ? "edited" : v.recorded ? "recorded" : "",
      };
    }),
    {
      key: "shared",
      label: "Shared",
      state: shared,
      tab: "info",
      note: sharedOn.length ? sharedOn.map((p) => p.short).join(" ") : "",
    },
  ];
  const next = stops.find((s) => !s.aside && (s.state === "owed" || s.state === "part")) || null;
  if (next) next.next = true;
  return { stops, next: next ? next.label : null };
}

export function controlList(state, platforms) {
  const rowFor = Object.fromEntries(state.rows.map((r) => [r.slug, r]));
  const desk = store.all();
  const posts = state.posts.map((p) => {
    const row = rowFor[p.slug];
    const mine = desk[p.slug] || { reviewed: "", notes: [] };
    const videos = store.loadVideos(p.slug);
    const line = lineFor(p, row, state.headlines[p.slug], state.disk.social[p.slug], platforms, mine.reviewed, videos);
    return {
      slug: p.slug,
      title: p.title,
      date: p.date,
      theme: p.theme,
      draft: p.draft,
      row: row ? row.n : null,
      next: line.next,
      states: line.stops.map((s) => s.state),
      notes: store.counts(mine),
      thoughts: store.thoughtCounts(store.loadThoughts(p.slug)),
      videosPosted: Object.values(videos).filter((v) => v.posts.length).length,
    };
  });
  return { posts, today: state.now };
}

/* ---- across all posts: overview, pipeline and coverage ---------------- */

const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

export function controlOverview(state, { platforms, pace, themes, industries, audiences }) {
  const rowFor = Object.fromEntries(state.rows.map((r) => [r.slug, r]));
  const describe = (p) => ({
    slug: p.slug,
    title: p.title,
    date: p.date,
    theme: themes[p.theme] || p.theme,
    industries: p.industries.map((i) => industries[i] || i),
    audiences: p.audiences.map((a) => audiences[a] || a),
    words: p.words,
    linksIn: (state.inbound[p.slug] || []).length,
    linksOut: p.outbound.length,
    shared: platforms.filter((x) => posted(rowFor[p.slug]?.posts[x.key])).map((x) => x.short),
  });

  const coverage = (labels, bucket, listOf) =>
    Object.entries(labels).map(([key, label]) => {
      const last = state.lastOut[bucket][key];
      return {
        label,
        count: state.published.filter((p) => listOf(p).includes(key)).length,
        age: last ? daysBetween(last, state.now) : null,
      };
    });

  const next = state.readyToPost[0];
  return {
    pace: pace.label,
    postNext: next?.post ? { slug: next.slug, title: next.post.title, row: next.n } : null,
    setsDone: state.rows.filter((r) => r.complete).length,
    postsLive: state.rows.reduce((n, r) => n + r.postedCount, 0),
    lastPublish: state.lastPublish,
    sinceLast: state.lastPublish ? daysBetween(state.lastPublish, state.now) : null,
    missed: state.missed,
    findings: state.drift.map((d) => ({ level: d.level, title: d.title, detail: d.detail })),
    published: state.published.map(describe),
    // stalest ground first
    drafts: state.nextUp.map((n) => ({ ...describe(n.post), stale: n.score >= 900 ? "never" : n.score })),
    coverage: {
      Theme: coverage(themes, "theme", (p) => [p.theme]),
      Industry: coverage(industries, "industry", (p) => p.industries),
      Audience: coverage(audiences, "audience", (p) => p.audiences),
    },
  };
}

/* The post's high points are its own section headings, so every post has them
   and they stay right after an edit. Its main idea is its description. */
const highPoints = (content) =>
  [...content.matchAll(/^##\s+(.+?)\s*$/gm)].map((m) => m[1].replace(/[*`]/g, ""));

/* ---- the post itself -------------------------------------------------- */

const attr = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

const toHTML = (md) =>
  micromark(md, { extensions: [gfm()], htmlExtensions: [gfmHtml()] });

/**
 * Markdown to HTML, with the one MDX component the posts use. Raw HTML in a
 * post stays escaped (micromark's default). Links to other posts jump inside
 * the control; every other link opens outside it.
 */
function renderBody(content) {
  const parts = content.split(/(<Callout[^>]*>[\s\S]*?<\/Callout>)/g);
  const html = parts
    .map((part) => {
      const m = part.match(/^<Callout([^>]*)>([\s\S]*?)<\/Callout>$/);
      if (!m) return toHTML(part);
      const label = (m[1].match(/label="([^"]*)"/) || [])[1];
      return (
        "<aside class='callout'>" +
        (label ? `<p class='callout-label'>${attr(label)}</p>` : "") +
        toHTML(m[2].trim()) +
        "</aside>"
      );
    })
    .join("\n");
  return html
    .replace(/<a href="\/awakening\/([a-z0-9-]+)"/g, '<a class="inpost" href="#$1"')
    .replace(/<a href="(?!#)/g, '<a target="_blank" rel="noreferrer" href="');
}

export function controlPost(state, slug, assets, { platforms, postsDir, siteUrl, themeLabel }) {
  const post = state.posts.find((p) => p.slug === slug);
  if (!post) return null;
  const row = state.rows.find((r) => r.slug === slug) || null;
  const headline = state.headlines[slug] || null;
  const ledger = state.ledger[slug] || {};
  const raw = fs.readFileSync(path.join(postsDir, post.file), "utf8");
  const { data, content } = matter(raw);
  const desk = store.load(slug);
  const videos = store.loadVideos(slug);
  const line = lineFor(post, row, headline, state.disk.social[slug], platforms, desk.reviewed, videos);

  // Only the findings that are about this post.
  const flags = state.drift
    .filter((d) => {
      const text = `${d.title} ${d.detail}`;
      return (
        d.title.startsWith(`${slug} `) ||
        text.includes(`\`${slug}\``) ||
        (row && new RegExp(`\\b[Rr]ow ${row.n}\\b`).test(d.title))
      );
    })
    .map((d) => ({ level: d.level, title: d.title, detail: d.detail }));

  const titleOf = (s) => state.posts.find((p) => p.slug === s)?.title || s;

  return {
    slug,
    title: post.title,
    description: post.description,
    date: post.date,
    updated: post.updated,
    draft: post.draft,
    theme: themeLabel[post.theme] || post.theme,
    words: post.words,
    query: ledger.query || "",
    row: row ? row.n : null,
    image: data.image || "",
    imageAlt: data.imageAlt || "",
    html: renderBody(content),
    points: highPoints(content),
    preview: `${siteUrl}/awakening/${encodeURIComponent(slug)}`,
    linksOut: post.outbound.map((s) => ({ slug: s, title: titleOf(s) })),
    linksIn: (state.inbound[slug] || []).map((s) => ({ slug: s, title: titleOf(s) })),
    headline,
    line: line.stops,
    videos,
    thoughts: store
      .loadThoughts(slug)
      .thoughts.filter((t) => !t.removed)
      .map((t) => ({ ...t, waiting: store.waiting(t) })),
    desk: { reviewed: desk.reviewed, notes: desk.notes.filter((n) => n.state !== "removed") },
    shared: platforms.map((p) => {
      const cell = row ? row.posts[p.key] : "—";
      const date = (cell.match(/\d{4}-\d{2}-\d{2}/) || [])[0] || "";
      const url = (cell.match(/https?:\/\/\S+/) || [])[0] || "";
      return { key: p.key, label: p.label, date, url };
    }),
    flags,
    assets,
  };
}
