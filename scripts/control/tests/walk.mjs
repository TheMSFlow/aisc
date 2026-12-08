#!/usr/bin/env node
/**
 * walk.mjs -- walks the Awakening control end to end. Run after changing it:
 *
 *     node scripts/control/tests/walk.mjs
 *
 * It starts its own copy on another port, with a throwaway desk folder and a
 * throwaway copy of DISTRIBUTION_LOG.md, so nothing of the founder's is touched.
 */

import { spawn, execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const PORT = 3000 + 400 + Math.floor(Math.random() * 500);
const BASE = `http://localhost:${PORT}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "awakening-walk-"));
const LOG = path.join(tmp, "DISTRIBUTION_LOG.md");
const real = path.join(ROOT, "agent-guides/blog/DISTRIBUTION_LOG.md");
const realBefore = fs.readFileSync(real, "utf8");
fs.copyFileSync(real, LOG);

const env = { ...process.env, DASHBOARD_PORT: String(PORT), AWAKENING_DESK: path.join(tmp, "desk"), AWAKENING_DISTLOG: LOG };
const server = spawn(process.execPath, ["scripts/dashboard.mjs"], { cwd: ROOT, env, stdio: "ignore" });

const get = async (url) => (await fetch(BASE + url)).json();
const send = async (url, body, headers = {}) => {
  const res = await fetch(BASE + url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  return { status: res.status, ...(await res.json()) };
};
const ok = async (url, body) => {
  const out = await send(url, body);
  assert.equal(out.ok, true, `${url} ${body.action || ""}: ${out.error}`);
  return out;
};
const cli = (file, ...args) =>
  execFileSync(process.execPath, [`scripts/control/${file}`, ...args], { cwd: ROOT, env, encoding: "utf8" });

let done = 0;
async function step(name, fn) {
  await fn();
  done++;
  console.log(`  ok  ${name}`);
}

try {
  for (let i = 0; ; i++) {
    try {
      await fetch(BASE);
      break;
    } catch (e) {
      if (i > 50) throw e;
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  let slug;
  const post = () => get(`/api/control/post?slug=${slug}`);

  await step("the screen and its files are served; the old pages are gone", async () => {
    for (const url of ["/", "/control/app.css", "/control/app.js"]) assert.equal((await fetch(BASE + url)).status, 200, url);
    for (const url of ["/old", "/dashboard.js", "/api/state"]) assert.equal((await fetch(BASE + url)).status, 404, url);
  });

  await step("every post opens, with its picture", async () => {
    const { posts } = await get("/api/control");
    assert.ok(posts.length > 0);
    slug = posts.find((p) => !p.draft).slug;
    for (const p of posts) {
      const d = await get(`/api/control/post?slug=${p.slug}`);
      assert.ok(d.html && d.points.length, `${p.slug} has no text or high points`);
      assert.ok(!/&lt;[A-Z]/.test(d.html), `${p.slug} shows a component as text`);
      if (d.image) assert.equal((await fetch(BASE + d.image)).status, 200, d.image);
    }
  });

  await step("overview, pipeline and coverage", async () => {
    const o = await get("/api/control/overview");
    assert.ok(o.published.length && Object.keys(o.coverage).length === 3 && Array.isArray(o.findings));
  });

  await step("another site, or a plain form, cannot write", async () => {
    assert.equal((await send("/api/control/note", { slug }, { Origin: "http://elsewhere.example" })).status, 403);
    assert.equal((await fetch(`${BASE}/api/post`, { method: "POST", body: "x=1" })).status, 403);
    assert.equal((await send("/api/control/note", { slug: "../x", action: "add", text: "x" })).status, 400);
  });

  await step("a note: added, answered by the agent, closed by him, reviewed", async () => {
    await ok("/api/control/note", { slug, action: "add", text: "Walk note", quote: "x" });
    assert.match(cli("notes.mjs"), /Walk note/);
    assert.equal((await send("/api/control/note", { slug, action: "answer", id: 1, reply: "x" })).ok, false);
    cli("notes.mjs", "answer", slug, "1", "Done");
    assert.equal((await post()).desk.notes[0].state, "answered");
    await ok("/api/control/note", { slug, action: "close", id: 1 });
    await ok("/api/control/note", { slug, action: "reviewed" });
    assert.ok((await post()).desk.reviewed);
  });

  await step("videos: recorded, edited, posted; bad links refused", async () => {
    await ok("/api/control/video", { slug, kind: "long", action: "edited" });
    assert.equal((await post()).line.find((s) => s.key === "long").state, "part");
    assert.equal((await send("/api/control/video", { slug, kind: "long", action: "post", date: "2026-01-02", url: "javascript:x" })).ok, false);
    await ok("/api/control/video", { slug, kind: "long", action: "post", date: "2026-01-02", url: "https://example.com/v" });
    assert.equal((await post()).line.find((s) => s.key === "long").state, "done");
  });

  await step("a thought: saved, marked, drafted, read, posted; his words unchanged", async () => {
    const words = "Walk thought\nsecond line";
    const { id } = await ok("/api/control/thought", { slug, action: "save", text: words });
    assert.equal((await send("/api/control/thought", { slug, action: "save", id, text: "  " })).ok, false);
    await ok("/api/control/thought", { slug, action: "use", kind: "post", id });
    assert.match(cli("thoughts.mjs"), /wants: a post/);
    const file = path.join(tmp, "draft.txt");
    fs.writeFileSync(file, "A drafted post");
    cli("thoughts.mjs", "draft", slug, String(id), "post", "--file", file);
    await ok("/api/control/thought", { slug, action: "read", kind: "post", id });
    await ok("/api/control/thought", { slug, action: "post", kind: "post", id, date: "2026-01-02", url: "" });
    const t = (await post()).thoughts[0];
    assert.equal(t.text, words);
    assert.equal(t.drafts.length, 1);
    assert.equal(t.as.post.posts.length, 1);
  });

  await step("a share: written to the log copy, then cleared", async () => {
    const { posts } = await get("/api/control");
    const queued = posts.find((p) => p.row && !p.draft);
    const read = async () => (await get(`/api/control/post?slug=${queued.slug}`)).shared.find((x) => x.key === "YouTube");
    await ok("/api/post", { n: queued.row, platform: "YouTube", date: "2026-01-02", url: "https://example.com/y" });
    assert.equal((await read()).url, "https://example.com/y");
    await ok("/api/post", { n: queued.row, platform: "YouTube", clear: true });
    assert.equal((await read()).date, "");
    assert.equal(fs.readFileSync(real, "utf8"), realBefore, "the real log changed");
  });

  console.log(`\n  ${done} checks passed.`);
} catch (e) {
  console.error(`\n  FAILED after ${done} checks:\n${e.stack}`);
  process.exitCode = 1;
} finally {
  server.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
