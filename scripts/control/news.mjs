#!/usr/bin/env node
/**
 * news.mjs -- the news the daily agent finds, kept apart from his own ideas, in
 * content/desk/linkedin/news.json (gitignored). Shown in the bank's News tab,
 * where he edits, writes his position, or deletes (gone for good).
 *
 * The agent (agent-guides/blog/NEWS_GUIDE.md) uses it from the command line:
 *
 *     node scripts/control/news.mjs recent          what is already in, to avoid repeats
 *     node scripts/control/news.mjs add finds.json  add a run's finds (a JSON array)
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DESK } from "./store.mjs";

const FILE = path.join(DESK, "linkedin", "news.json");

export const NEWS_KINDS = [
  "Rules and regulation",
  "AI and people's jobs",
  "When AI goes wrong",
  "What leaders are doing",
  "AI in Nigeria and Africa",
  "Your sectors",
  "Launches that change a decision",
];
export const PLACES = ["Nigeria", "Africa", "Global", "United States", "Elsewhere"];

const pad = (n) => String(n).padStart(2, "0");
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const read = () => (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : { finds: [] });

function write(data) {
  const copy = path.join(DESK, "_copies", today(), "linkedin.news.json");
  if (fs.existsSync(FILE) && !fs.existsSync(copy)) {
    fs.mkdirSync(path.dirname(copy), { recursive: true });
    fs.copyFileSync(FILE, copy);
  }
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(`${FILE}.tmp`, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(`${FILE}.tmp`, FILE);
}

const norm = (url) => String(url || "").trim().replace(/[?#].*$/, "").replace(/\/+$/, "").toLowerCase();
const text = (x) => String(x ?? "").trim();
const long = (d) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

/** The finds as bank items, newest first. */
export function news() {
  return read()
    .finds.slice()
    .sort((a, b) => (b.found + b.published).localeCompare(a.found + a.published))
    .map((f) => ({ ...f, tab: "news", project: `Found ${long(f.found)}`, title: f.headline, part: f.kind, file: "" }));
}

function check(f) {
  const out = {
    headline: text(f.headline),
    source: text(f.source),
    link: text(f.link),
    published: text(f.published),
    kind: text(f.kind),
    place: text(f.place),
    what: text(f.what),
    why: text(f.why),
    question: text(f.question),
  };
  if (!out.headline) throw new Error("A find needs its headline");
  if (!/^https?:\/\/\S+$/.test(out.link)) throw new Error(`"${out.headline}": the link must be the story's own address`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(out.published)) throw new Error(`"${out.headline}": published must be YYYY-MM-DD`);
  if (!NEWS_KINDS.includes(out.kind)) throw new Error(`"${out.headline}": kind must be one of: ${NEWS_KINDS.join("; ")}`);
  if (!PLACES.includes(out.place)) throw new Error(`"${out.headline}": place must be one of: ${PLACES.join(", ")}`);
  if (!out.source || !out.what || !out.why || !out.question) throw new Error(`"${out.headline}": source, what, why and question are all needed`);
  return out;
}

/** Add a run's finds. A story already in the bank (same link or headline) is skipped. */
export function addFinds(list) {
  if (!Array.isArray(list) || !list.length) throw new Error("Give the finds as a JSON array");
  const checked = list.map(check); // all or nothing
  const data = read();
  const links = new Set(data.finds.map((f) => norm(f.link)));
  const heads = new Set(data.finds.map((f) => f.headline.toLowerCase()));
  const added = [];
  const skipped = [];
  const found = today();
  for (const f of checked) {
    if (links.has(norm(f.link)) || heads.has(f.headline.toLowerCase())) {
      skipped.push(f.headline);
      continue;
    }
    links.add(norm(f.link));
    heads.add(f.headline.toLowerCase());
    const id = `news-${Date.now().toString(36)}-${added.length}`;
    data.finds.unshift({ id, ...f, found, position: "", updated: "" });
    added.push(f.headline);
  }
  if (added.length) write(data);
  return { added, skipped };
}

/** His changes from the bank: edit the words or his position, or delete for good. */
export function changeFind({ action, id, headline, what, why, question, position }) {
  const data = read();
  const i = data.finds.findIndex((f) => f.id === id);
  if (i === -1) throw new Error("This story is no longer in the bank");
  if (action === "delete") data.finds.splice(i, 1);
  else if (action === "edit") {
    if (!text(headline)) throw new Error("A story needs its headline");
    Object.assign(data.finds[i], {
      headline: text(headline),
      what: String(what ?? ""),
      why: String(why ?? ""),
      question: String(question ?? ""),
      position: String(position ?? ""),
      updated: new Date().toISOString(),
    });
  } else throw new Error("Unknown action");
  write(data);
  return { id };
}

/* ---- command line, for the agent ---- */

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, arg] = process.argv.slice(2);
  try {
    if (cmd === "recent") {
      const since = new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10);
      const rows = read().finds.filter((f) => f.found >= since);
      console.log(`${rows.length} finds in the last 14 days:`);
      for (const f of rows) console.log(`- ${f.found} | ${f.kind} | ${f.place} | ${f.headline} | ${f.link}`);
    } else if (cmd === "add") {
      const { added, skipped } = addFinds(JSON.parse(fs.readFileSync(arg, "utf8")));
      console.log(`Added ${added.length}:`);
      added.forEach((h) => console.log(`  + ${h}`));
      if (skipped.length) console.log(`Already in the bank, skipped ${skipped.length}:`), skipped.forEach((h) => console.log(`  = ${h}`));
    } else {
      console.log("Use: news.mjs recent | news.mjs add finds.json");
      process.exitCode = 1;
    }
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
