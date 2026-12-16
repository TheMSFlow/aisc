/**
 * bank.mjs -- the LinkedIn idea bank: every piece of content proposed or drafted
 * outside the Awakening blog, read from the files where it lives, plus the
 * founder's own ideas (content/desk/linkedin/ideas.json).
 *
 * Each piece is an exact block of text in its file (a heading section, or one
 * part of a day in the Office Sprint calendar). Saving an edit replaces that
 * block in its file; deleting removes it from its file (founder, 2026-12-16:
 * "if I edit you update it, if I delete you remove it from the system entirely").
 * A block that changed on disk since it was opened is refused, never overwritten.
 * The first change of each day copies the file as it stood to
 * content/desk/_copies/<day>/bank/, as the rest of the control does.
 *
 * The Awakening blog posts are not here: they have their own view.
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { DESK } from "./store.mjs";
import { news } from "./news.mjs";

const AISC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// AWAKENING_ECOSYSTEM points tests at a throwaway copy of the source files.
export const ECO = process.env.AWAKENING_ECOSYSTEM || path.resolve(AISC, "..");
const IDEAS = path.join(DESK, "linkedin", "ideas.json");
const MD_TO_DOCX = path.join(os.homedir(), ".claude/tools/md-to-docx/md-to-docx.mjs");

export const TABS = [
  ["ideas", "My ideas"],
  ["news", "News"],
  ["posts", "Posts"],
  ["formats", "Carousels, polls"],
  ["videos", "Videos"],
  ["skool", "Skool"],
];

export const KINDS = ["Thought", "Story or memory", "Viral post", "News", "Show the work"];

/* Where content lives. `level` is the heading level that starts a piece. */
const SOURCES = [
  { id: "sprint", project: "AI Office Sprint calendar", file: "_content/AI-Stakeholder-Office-Sprint/CONTENT_CALENDAR.md", level: 2, match: /^Day \d+/, split: true },
  { id: "aot", project: "AOT Lagos 2026", file: "_business/Outreach/projects/AOT-Lagos-2026/POSTS.md", level: 3, tab: "posts" },
  { id: "jobberman", project: "Jobberman Roundtable 2026", file: "_business/Outreach/projects/Jobberman-Roundtable-2026/POSTS.md", level: 2, tab: "posts" },
  { id: "msme", project: "MSME KSS repurposing", file: "_content/MSME-KSS/REPURPOSE_PACK.md", level: 3, tab: (t) => (/^Carousel/i.test(t) ? "formats" : "posts") },
  { id: "msme-intro", project: "MSME KSS repurposing", file: "_content/MSME-KSS/OFFICE_SPRINT_INTRO.md", whole: true, tab: "posts" },
  { id: "skool", project: "Skool", dir: "_education/skool/content", whole: true, tab: "skool" },
  // The series' master is his Google Doc; these are local copies, so they are shown, not changed.
  { id: "series", project: "Becoming an AI Stakeholder", dir: "_content/Becoming-an-AI-Stakeholder/1-input/scripts-doc", only: /^ep\d+\.md$/, whole: true, tab: "videos", readOnly: "The master of each episode is the scripts Google Doc. This is the local copy, so it is shown here but not changed." },
];

const LABEL = /^\*\*(Video script|LinkedIn post|LinkedIn poll)[^*]*\*\*/;
const sha = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 12);
const today = () => new Date().toISOString().slice(0, 10);
const clean = (t) => t.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();

/* Heading sections of one level, as exact [start, end) offsets into the text.
   A section ends at the next heading of the same or a higher level, and its
   trailing blank lines and --- separators stay outside it. */
function sections(text, level) {
  const lines = text.split(/(?<=\n)/);
  const heads = [];
  let at = 0;
  let fence = false;
  for (const line of lines) {
    if (/^```/.test(line)) fence = !fence;
    const m = !fence && /^(#{1,6}) (.*)/.exec(line);
    if (m) heads.push({ at, depth: m[1].length, title: m[2].trim() });
    at += line.length;
  }
  const out = [];
  heads.forEach((hd, i) => {
    if (hd.depth !== level) return;
    const next = heads.slice(i + 1).find((x) => x.depth <= level);
    let end = next ? next.at : text.length;
    let body = text.slice(hd.at, end);
    const trimmed = body.replace(/(\s*\n---\s*)+\s*$/, "\n").replace(/\s+$/, "\n");
    end = hd.at + trimmed.length;
    out.push({ title: hd.title, start: hd.at, end });
  });
  return out;
}

/* The parts of one Office Sprint day: its video script and its post or poll. */
function dayParts(text, sec) {
  const block = text.slice(sec.start, sec.end);
  const lines = block.split(/(?<=\n)/);
  const marks = [];
  let at = 0;
  for (const line of lines) {
    const m = LABEL.exec(line);
    if (m) marks.push({ at, label: clean(m[0]) });
    at += line.length;
  }
  return marks.map((m, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].at : block.length;
    const part = block.slice(m.at, end).replace(/\s+$/, "\n");
    const tab = /Video/.test(m.label) ? "videos" : /poll|carousel/i.test(m.label) ? "formats" : "posts";
    return { label: m.label, tab, start: sec.start + m.at, end: sec.start + m.at + part.length };
  });
}

function filesOf(src) {
  if (src.file) return [src.file];
  const dir = path.join(ECO, src.dir);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith(".md") && (!src.only || src.only.test(f)))
    .sort()
    .map((f) => `${src.dir}/${f}`);
}

/* What he edits: the words themselves, without the label, heading or code
   fence around them, which stay in the file as they are. */
export function parts(text) {
  const fence = [...text.matchAll(/^```[^\n]*\n/gm)];
  if (fence.length === 2) {
    const open = fence[0].index + fence[0][0].length;
    return { prefix: text.slice(0, open), body: text.slice(open, fence[1].index), suffix: text.slice(fence[1].index) };
  }
  const m = /^(?:#{1,6} [^\n]*|\*\*[^\n]*\*\*)\n(?:\s*\n)*/.exec(text);
  if (m) return { prefix: m[0], body: text.slice(m[0].length), suffix: "" };
  return { prefix: "", body: text, suffix: "" };
}

const firstHeading = (text) => clean((/^#{1,6} (.*)/m.exec(text) || [, ""])[1]).replace(/^#+/, "");

/* Every piece, read fresh from disk. */
export function pieces() {
  const out = [];
  for (const src of SOURCES) {
    for (const rel of filesOf(src)) {
      const full = path.join(ECO, rel);
      if (!fs.existsSync(full)) continue;
      const text = fs.readFileSync(full, "utf8");
      const add = (p) => {
        const body = text.slice(p.start, p.end);
        out.push({
          id: `${src.id}:${sha(rel + "|" + p.key)}`,
          source: src.id,
          project: src.project,
          file: rel,
          tab: p.tab,
          title: p.title,
          part: p.part || "",
          context: p.context || "",
          posted: /\(posted/i.test(p.title),
          offer: /offer/i.test(p.title),
          readOnly: src.readOnly || "",
          text: body,
          body: parts(body).body,
          snippet: clean(parts(body).body.replace(/^[>#*\s|`-]+/gm, "")).slice(0, 90),
        });
      };
      if (src.whole) {
        add({ key: "whole", start: 0, end: text.length, tab: src.tab, title: firstHeading(text) || path.basename(rel, ".md") });
        continue;
      }
      for (const sec of sections(text, src.level)) {
        if (src.match && !src.match.test(sec.title)) continue;
        const title = clean(sec.title);
        if (src.split) {
          const parts = dayParts(text, sec);
          const head = text.slice(sec.start, parts.length ? parts[0].start : sec.end);
          const context = clean(head.split("\n").slice(1).join(" "));
          for (const p of parts) add({ ...p, key: `${sec.title}|${p.label}`, title, part: p.label, context });
          continue;
        }
        const tab = typeof src.tab === "function" ? src.tab(title) : src.tab;
        add({ key: sec.title, start: sec.start, end: sec.end, tab, title });
      }
    }
  }
  return out;
}

/* --------------------------------------------------------- the ideas file */

const readIdeas = () => (fs.existsSync(IDEAS) ? JSON.parse(fs.readFileSync(IDEAS, "utf8")) : { ideas: [] });

function safetyCopy(full, rel) {
  const copy = path.join(DESK, "_copies", today(), "bank", rel.replace(/[\\/]/g, "__"));
  if (fs.existsSync(full) && !fs.existsSync(copy)) {
    fs.mkdirSync(path.dirname(copy), { recursive: true });
    fs.copyFileSync(full, copy);
  }
}

function writeAtomic(full, text) {
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(`${full}.tmp`, text, "utf8");
  fs.renameSync(`${full}.tmp`, full);
}

export function ideas() {
  return readIdeas().ideas.map((i) => ({ ...i, tab: "ideas", project: i.kind, title: i.title || clean(i.words).slice(0, 70) }));
}

export function changeIdea({ action, id, kind, words, link, angle }) {
  const data = readIdeas();
  if (action === "delete") {
    const before = data.ideas.length;
    data.ideas = data.ideas.filter((i) => i.id !== id);
    if (data.ideas.length === before) throw new Error("No such idea");
  } else {
    if (!KINDS.includes(kind)) throw new Error("Choose what kind of idea it is");
    if (!String(words || "").trim()) throw new Error("Write the idea first");
    const fields = { kind, words: String(words), link: String(link || "").trim(), angle: String(angle || "") };
    if (action === "add") {
      id = `idea-${Date.now().toString(36)}`;
      data.ideas.unshift({ id, ...fields, created: new Date().toISOString(), updated: "" });
    } else if (action === "edit") {
      const idea = data.ideas.find((i) => i.id === id);
      if (!idea) throw new Error("No such idea");
      Object.assign(idea, fields, { updated: new Date().toISOString() });
    } else throw new Error("Unknown action");
  }
  safetyCopy(IDEAS, "desk/linkedin/ideas.json");
  writeAtomic(IDEAS, JSON.stringify(data, null, 2));
  return { id };
}

/* ------------------------------------------------- pieces in their files */

function refreshWordCopy(full) {
  const docx = full.replace(/\.md$/, ".docx");
  if (!fs.existsSync(docx) || !fs.existsSync(MD_TO_DOCX)) return;
  spawn(process.execPath, [MD_TO_DOCX, full], { detached: true, stdio: "ignore" }).unref();
}

/* Edit or delete one piece. `seen` is the text as it was opened. */
export function changePiece({ action, id, seen, text }) {
  const piece = pieces().find((p) => p.id === id);
  if (!piece) throw new Error("This piece is no longer in its file. Reload to see the current bank.");
  if (piece.readOnly) throw new Error(piece.readOnly);
  if (piece.text !== seen) throw new Error("This piece changed in its file since you opened it. Reload, then make the change again.");
  const full = path.join(ECO, piece.file);
  const all = fs.readFileSync(full, "utf8");
  const at = all.indexOf(seen);
  if (at < 0 || all.indexOf(seen, at + 1) >= 0) throw new Error("This piece could not be found exactly once in its file. Nothing was changed.");

  let next;
  if (action === "edit") {
    // `text` is the words only; the label, heading and fence around them are kept.
    let words = String(text ?? "");
    if (!words.trim()) throw new Error("A piece cannot be saved empty. Delete it instead.");
    if (!words.endsWith("\n")) words += "\n";
    const { prefix, suffix } = parts(seen);
    next = all.slice(0, at) + prefix + words + suffix + all.slice(at + seen.length);
  } else if (action === "delete") {
    if (piece.source === "msme-intro" || piece.file.startsWith("_education/skool/")) {
      safetyCopy(full, piece.file);
      fs.unlinkSync(full);
      const docx = full.replace(/\.md$/, ".docx");
      if (fs.existsSync(docx)) fs.unlinkSync(docx);
      return { removed: piece.file };
    }
    next = all.slice(0, at) + all.slice(at + seen.length);
    // A section's own separator goes with it: no "---" left stacked on "---".
    next = next.replace(/\n---\s*\n(\s*\n)*---\s*\n/g, "\n---\n\n").replace(/\n{3,}/g, "\n\n");
    // An Office Sprint day with nothing left in it goes too.
    if (piece.source === "sprint") {
      const day = sections(next, 2).find((s) => clean(s.title) === piece.title);
      if (day && !dayParts(next, day).length) {
        next = (next.slice(0, day.start) + next.slice(day.end)).replace(/\n---\s*\n(\s*\n)*---\s*\n/g, "\n---\n\n").replace(/\n{3,}/g, "\n\n");
      }
    }
  } else throw new Error("Unknown action");

  safetyCopy(full, piece.file);
  writeAtomic(full, next);
  refreshWordCopy(full);
  return {};
}

/* Everything the page needs. */
export function bank() {
  const all = [...ideas(), ...news(), ...pieces()];
  return {
    tabs: TABS.map(([key, label]) => ({ key, label, count: all.filter((p) => p.tab === key).length })),
    kinds: KINDS,
    items: all,
  };
}
