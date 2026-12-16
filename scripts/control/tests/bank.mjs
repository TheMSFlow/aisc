#!/usr/bin/env node
/**
 * bank.mjs -- walks the LinkedIn idea bank. Run after changing bank.mjs or linkedin.js:
 *
 *     node scripts/control/tests/bank.mjs
 *
 * It copies every source file into a throwaway folder and starts its own control
 * on another port pointed at the copies, so none of the founder's files is touched.
 */

import { spawn, spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const ECO = path.resolve(ROOT, "..");
const PORT = 3000 + 900 + Math.floor(Math.random() * 90);
const BASE = `http://localhost:${PORT}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "awakening-bank-"));
const eco = path.join(tmp, "eco");

for (const rel of [
  "_content/AI-Stakeholder-Office-Sprint/CONTENT_CALENDAR.md",
  "_business/Outreach/projects/AOT-Lagos-2026/POSTS.md",
  "_business/Outreach/projects/Jobberman-Roundtable-2026/POSTS.md",
  "_content/MSME-KSS/REPURPOSE_PACK.md",
  "_content/MSME-KSS/OFFICE_SPRINT_INTRO.md",
  "_education/skool/content",
  "_content/Becoming-an-AI-Stakeholder/1-input/scripts-doc",
]) {
  const from = path.join(ECO, rel);
  if (!fs.existsSync(from)) continue;
  fs.cpSync(from, path.join(eco, rel), { recursive: true, filter: (f) => !f.endsWith(".docx") });
}

const env = { ...process.env, DASHBOARD_PORT: String(PORT), AWAKENING_DESK: path.join(tmp, "desk"), AWAKENING_ECOSYSTEM: eco };
const server = spawn(process.execPath, ["scripts/dashboard.mjs"], { cwd: ROOT, env, stdio: "ignore" });

const bank = async () => (await fetch(`${BASE}/api/linkedin/bank`)).json();
const send = async (url, body) => {
  const res = await fetch(BASE + url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return res.json();
};
const read = (rel) => fs.readFileSync(path.join(eco, rel), "utf8");

try {
  for (let i = 0; i < 40; i++) {
    try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 150)); }
  }
  let b = await bank();
  const count = (tab) => b.items.filter((i) => i.tab === tab).length;
  assert.ok(count("posts") > 0 && count("videos") > 0, "the bank reads posts and videos");
  assert.equal((await fetch(`${BASE}/linkedin`)).status, 200, "the page is served");

  // Edit one Office Sprint post: only that block changes.
  const CAL = "_content/AI-Stakeholder-Office-Sprint/CONTENT_CALENDAR.md";
  const before = read(CAL);
  const post = b.items.find((i) => i.source === "sprint" && i.part === "LinkedIn post");
  const edited = post.text.replace("```\n", "```\nEDITED LINE\n");
  const editedBody = "EDITED LINE\n" + post.body;
  let r = await send("/api/linkedin/piece", { action: "edit", id: post.id, seen: post.text, text: editedBody });
  assert.ok(r.ok, r.error);
  assert.equal(read(CAL), before.replace(post.text, edited), "only that block changed");

  // A stale copy is refused.
  r = await send("/api/linkedin/piece", { action: "edit", id: post.id, seen: post.text, text: "x" });
  assert.equal(r.ok, false, "an out-of-date edit is refused");

  // Delete a video script: gone from the file, the day's post stays.
  b = await bank();
  const video = b.items.find((i) => i.source === "sprint" && i.part === "Video script" && i.title === post.title);
  r = await send("/api/linkedin/piece", { action: "delete", id: video.id, seen: video.text });
  assert.ok(r.ok, r.error);
  assert.ok(!read(CAL).includes(video.text), "the video script is removed");
  assert.ok(read(CAL).includes("EDITED LINE"), "the post of that day is kept");

  // Delete the post too: the whole day goes.
  b = await bank();
  const rest = b.items.find((i) => i.source === "sprint" && i.title === post.title);
  r = await send("/api/linkedin/piece", { action: "delete", id: rest.id, seen: rest.text });
  assert.ok(r.ok, r.error);
  assert.ok(!read(CAL).includes(post.title.split("·")[0].trim() + " · "), "the empty day is removed");
  assert.ok(!/---\s*\n\s*---/.test(read(CAL)), "no stacked separators are left");

  // Delete an AOT post.
  const AOT = "_business/Outreach/projects/AOT-Lagos-2026/POSTS.md";
  b = await bank();
  const aot = b.items.find((i) => i.source === "aot" && /Reserve/.test(i.title));
  r = await send("/api/linkedin/piece", { action: "delete", id: aot.id, seen: aot.text });
  assert.ok(r.ok, r.error);
  assert.ok(!read(AOT).includes(aot.text), "the AOT post is removed");

  // Series episodes are read only.
  const ep = b.items.find((i) => i.source === "series");
  if (ep) {
    r = await send("/api/linkedin/piece", { action: "edit", id: ep.id, seen: ep.text, text: "x" });
    assert.equal(r.ok, false, "series episodes are not changed");
  }

  // Ideas: add, edit, delete for good.
  r = await send("/api/linkedin/idea", { action: "add", kind: "Viral post", words: "A post about the ghosting of candidates", link: "https://example.com/p" });
  assert.ok(r.ok, r.error);
  const id = r.id;
  r = await send("/api/linkedin/idea", { action: "edit", id, kind: "Viral post", words: "Changed words", link: "", angle: "My angle" });
  assert.ok(r.ok, r.error);
  b = await bank();
  assert.equal(b.items.find((i) => i.id === id).words, "Changed words");
  r = await send("/api/linkedin/idea", { action: "add", kind: "Nonsense", words: "x" });
  assert.equal(r.ok, false, "an idea needs a known kind");
  r = await send("/api/linkedin/idea", { action: "delete", id });
  assert.ok(r.ok, r.error);
  b = await bank();
  assert.ok(!b.items.some((i) => i.id === id), "the idea is gone");

  // The month board: Wednesdays from now take blog posts not yet on LinkedIn, once.
  const now = new Date();
  const nextYm = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const ym2 = `${nextYm.getFullYear()}-${String(nextYm.getMonth() + 1).padStart(2, "0")}`;
  let m = await (await fetch(`${BASE}/api/linkedin/board?month=${ym2}`)).json();
  assert.ok(m.weeks.length >= 4, "the month has weeks");
  assert.ok(m.weeks.flat().every((d) => d.wd >= 1 && d.wd <= 5), "weekdays only");
  const weds = m.weeks.flat().filter((d) => d.wd === 3);
  assert.ok(weds.every((d) => d.slot?.kind === "blog"), "every Wednesday has a blog post");
  assert.ok(m.weeks.flat().filter((d) => d.wd !== 3).every((d) => !d.slot), "other days are open");
  const slugs = weds.map((d) => d.slot.ref);
  assert.equal(new Set(slugs).size, slugs.length, "no blog post twice");
  assert.ok(slugs.every((s) => !m.blog.find((b) => b.slug === s).linkedin), "none already on LinkedIn");
  const again = await (await fetch(`${BASE}/api/linkedin/board?month=${ym2}`)).json();
  assert.deepEqual(again.weeks.flat().map((d) => d.slot?.ref), m.weeks.flat().map((d) => d.slot?.ref), "the board keeps its places");

  // Fill a Monday from the bank, move it along, clear it.
  const mon = m.weeks.flat().find((d) => d.wd === 1);
  const piece = m.bank[0];
  r = await send("/api/linkedin/slot", { date: mon.date, action: "set", kind: "bank", ref: piece.id, title: piece.title });
  assert.ok(r.ok, r.error);
  r = await send("/api/linkedin/slot", { date: mon.date, action: "set", kind: "bank", ref: piece.id, stage: "Drafted", note: "Use the Lagos line" });
  assert.ok(r.ok, r.error);
  m = await (await fetch(`${BASE}/api/linkedin/board?month=${ym2}`)).json();
  const got = m.weeks.flat().find((d) => d.date === mon.date).slot;
  assert.equal(got.stage, "Drafted");
  assert.equal(got.note, "Use the Lagos line");
  assert.equal(got.title, piece.title);
  r = await send("/api/linkedin/slot", { date: mon.date, action: "set", kind: "bank", ref: piece.id, stage: "Nonsense" });
  assert.equal(r.ok, false, "an unknown stage is refused");
  const weekend = [1, 2, 3, 4, 5, 6, 7].map((n) => `${ym2}-0${n}`).find((d) => [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay()));
  r = await send("/api/linkedin/slot", { date: weekend, action: "set", kind: "bank", ref: piece.id });
  assert.equal(r.ok, false, "weekends are refused");
  r = await send("/api/linkedin/slot", { date: mon.date, action: "clear" });
  assert.ok(r.ok, r.error);
  m = await (await fetch(`${BASE}/api/linkedin/board?month=${ym2}`)).json();
  assert.ok(!m.weeks.flat().find((d) => d.date === mon.date).slot, "the day is open again");

  // News: the agent adds finds from the command line; he edits and deletes them.
  const find = {
    headline: "A regulator sets rules for AI in lending",
    source: "Test Wire",
    link: "https://example.com/news/ai-lending",
    published: "2026-12-15",
    kind: "Rules and regulation",
    place: "Nigeria",
    what: "Two sentences of what happened.",
    why: "Why a leader should care.",
    question: "Should a bank tell customers when AI made the decision?",
  };
  const finds = path.join(tmp, "finds.json");
  const run = (file) => spawnSync(process.execPath, ["scripts/control/news.mjs", "add", file], { cwd: ROOT, env, encoding: "utf8" });
  fs.writeFileSync(finds, JSON.stringify([find, { ...find, kind: "Gossip", link: "https://example.com/x", headline: "Other" }]));
  assert.notEqual(run(finds).status, 0, "a wrong kind is refused, and nothing is added");
  b = await bank();
  assert.equal(b.items.filter((i) => i.tab === "news").length, 0);
  fs.writeFileSync(finds, JSON.stringify([find]));
  assert.equal(run(finds).status, 0, "a good find is added");
  assert.match(run(finds).stdout, /skipped 1/, "the same story is not added twice");
  b = await bank();
  const story = b.items.find((i) => i.tab === "news");
  assert.equal(story.title, find.headline);
  r = await send("/api/linkedin/news", { action: "edit", id: story.id, headline: find.headline, what: "w", why: "y", question: "q", position: "My view" });
  assert.ok(r.ok, r.error);
  b = await bank();
  assert.equal(b.items.find((i) => i.id === story.id).position, "My view");
  r = await send("/api/linkedin/news", { action: "delete", id: story.id });
  assert.ok(r.ok, r.error);
  b = await bank();
  assert.ok(!b.items.some((i) => i.id === story.id), "the story is gone");

  // A safety copy of each changed file was kept for the day.
  assert.ok(fs.readdirSync(path.join(tmp, "desk/_copies")).length, "copies were kept");
  console.log("bank walk: all checks passed");
} finally {
  server.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
