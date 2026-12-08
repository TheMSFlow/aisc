/**
 * store.mjs -- what the founder records about each post, in content/desk/<slug>/:
 * notes.json (review notes), videos.json (the long and short video) and
 * thoughts.json (his own writing, drafts from it, and where those went).
 * Private and gitignored (this repo is pushed).
 *
 * Nothing is deleted: a removed note is kept and marked, and the first change of
 * each day copies the file as it stood to content/desk/_copies/<day>/.
 *
 * A note is open, then answered (by an agent), then closed (by the founder).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// AWAKENING_DESK points tests at a throwaway folder.
export const DESK = process.env.AWAKENING_DESK || path.join(ROOT, "content/desk");

const SLUG = /^[a-z0-9-]+$/;
const today = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

function fileFor(slug, name = "notes") {
  if (!SLUG.test(slug)) throw new Error("Not a post name");
  return path.join(DESK, slug, `${name}.json`);
}

// A file that cannot be read must stop everything, never be written over.
const read = (file, empty) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : empty);

function write(slug, name, data) {
  const file = fileFor(slug, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const copy = path.join(DESK, "_copies", today(), name === "notes" ? `${slug}.json` : `${slug}.${name}.json`);
  if (fs.existsSync(file) && !fs.existsSync(copy)) {
    fs.mkdirSync(path.dirname(copy), { recursive: true });
    fs.copyFileSync(file, copy);
  }
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(`${file}.tmp`, file);
}

export const load = (slug) => read(fileFor(slug), { reviewed: "", notes: [] });
const save = (slug, data) => write(slug, "notes", data);

/** Every post that has a file, with its notes. */
export function all() {
  if (!fs.existsSync(DESK)) return {};
  const out = {};
  for (const dir of fs.readdirSync(DESK)) {
    if (SLUG.test(dir) && fs.existsSync(fileFor(dir))) out[dir] = load(dir);
  }
  return out;
}

export const counts = (data) => ({
  open: data.notes.filter((n) => n.state === "open").length,
  answered: data.notes.filter((n) => n.state === "answered").length,
});

const clip = (s, n) => String(s || "").slice(0, n);

export function change(slug, { action, id, text, quote, prefix, suffix, section, reply }) {
  const data = load(slug);
  const words = String(text || "").trim();
  const note = data.notes.find((n) => n.id === id);
  const need = (...states) => {
    if (!note) throw new Error("That note is not there");
    if (!states.includes(note.state)) throw new Error(`That note is ${note.state}`);
  };

  if (action === "add") {
    if (!words) throw new Error("The note is empty");
    data.notes.push({
      id: data.notes.reduce((m, n) => Math.max(m, n.id), 0) + 1,
      state: "open",
      created: today(),
      text: clip(words, 4000),
      quote: clip(quote, 2000),
      prefix: clip(prefix, 60),
      suffix: clip(suffix, 60),
      section: clip(section, 200),
      replies: [],
    });
  } else if (action === "edit") {
    need("open");
    if (!words) throw new Error("The note is empty");
    note.text = clip(words, 4000);
  } else if (action === "remove") {
    need("open", "answered", "closed");
    note.state = "removed";
  } else if (action === "close") {
    need("open", "answered");
    note.state = "closed";
    note.closed = today();
  } else if (action === "reopen") {
    // Back to the agent, with what is still wrong added to the note.
    need("answered", "closed");
    note.state = "open";
    if (words) note.replies.push({ by: "founder", date: today(), text: clip(words, 4000) });
  } else if (action === "answer") {
    need("open", "answered");
    const said = String(reply || "").trim();
    if (!said) throw new Error("The reply is empty");
    note.state = "answered";
    note.replies.push({ by: "agent", date: today(), text: clip(said, 4000) });
  } else if (action === "reviewed") {
    data.reviewed = today();
  } else if (action === "unreviewed") {
    data.reviewed = "";
  } else {
    throw new Error("Unknown action");
  }
  save(slug, data);
  return data;
}

/* ---- videos ------------------------------------------------------------- */

// Every post owes one of each (founder, 2026-11-29). Their lengths are guidance
// shown in the view, not something recorded.
export const KINDS = ["long", "short"];

const blank = () => ({ recorded: "", edited: "", posts: [] });

export function loadVideos(slug) {
  const data = read(fileFor(slug, "videos"), {});
  return { long: { ...blank(), ...data.long }, short: { ...blank(), ...data.short } };
}

/** owed, part (recorded or edited) or done (posted). */
export const videoState = (v) => (v.posts.length ? "done" : v.recorded || v.edited ? "part" : "owed");

/** Recording, editing and posting, for any one thing that gets posted. */
function track(v, action, { date, url, index }) {
  if (action === "recorded") v.recorded = today();
  else if (action === "edited") {
    v.recorded ||= today();
    v.edited = today();
  } else if (action === "unrecorded") v.recorded = v.edited = "";
  else if (action === "unedited") v.edited = "";
  else if (action === "post") {
    const link = String(url || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) throw new Error("Give the day it was posted");
    if (link && !/^https?:\/\/\S+$/.test(link)) throw new Error("The link must start with https://");
    v.posts.push({ date, url: link.slice(0, 600) });
    // a posted video was recorded and edited
    if ("recorded" in v) {
      v.recorded ||= date;
      v.edited ||= date;
    }
  } else if (action === "unpost") {
    if (!v.posts[index]) throw new Error("That post is not there");
    // kept, never deleted
    (v.removed ||= []).push(...v.posts.splice(index, 1));
  } else throw new Error("Unknown action");
}

export function changeVideo(slug, { kind, action, ...what }) {
  if (!KINDS.includes(kind)) throw new Error("Unknown video");
  const data = loadVideos(slug);
  track(data[kind], action, what);
  write(slug, "videos", data);
  return data;
}

/* ---- thoughts ----------------------------------------------------------- */

// His words are kept exactly as typed. A thought marked as a post or a video
// waits for a draft; the draft sits beside his words and never replaces them.
const USES = ["post", "video"];

export const loadThoughts = (slug) => read(fileFor(slug, "thoughts"), { thoughts: [] });

export function allThoughts() {
  if (!fs.existsSync(DESK)) return {};
  const out = {};
  for (const dir of fs.readdirSync(DESK)) {
    if (SLUG.test(dir) && fs.existsSync(fileFor(dir, "thoughts"))) out[dir] = loadThoughts(dir);
  }
  return out;
}

/** Which drafts a thought is waiting for: marked, and none yet or asked again. */
export const waiting = (t) =>
  t.removed ? [] : USES.filter((u) => t.as[u].on && (t.as[u].again || !t.drafts.some((d) => d.kind === u)));

export function changeThought(slug, { id, action, kind, text, words, ...what }) {
  const data = loadThoughts(slug);
  const t = data.thoughts.find((x) => x.id === id && !x.removed);
  const use = () => {
    if (!t) throw new Error("That thought is not there");
    if (!USES.includes(kind)) throw new Error("Unknown kind");
    return t.as[kind];
  };

  if (action === "save") {
    const said = String(text ?? "");
    // An emptied box must not wipe what he wrote; Remove is for that.
    if (!said.trim()) throw new Error("An empty thought is not saved");
    if (said.length > 20000) throw new Error("Too long for one thought: start another");
    if (id && !t) throw new Error("That thought is not there");
    if (t) {
      t.text = said;
      t.updated = today();
    } else {
      id = data.thoughts.reduce((m, x) => Math.max(m, x.id), 0) + 1;
      data.thoughts.push({
        id,
        created: today(),
        updated: today(),
        text: said,
        as: {
          post: { on: false, posts: [] },
          video: { on: false, recorded: "", edited: "", posts: [] },
        },
        drafts: [],
      });
    }
  } else if (action === "remove") {
    if (!t) throw new Error("That thought is not there");
    t.removed = today();
  } else if (action === "use") {
    use().on = !use().on;
  } else if (action === "again") {
    use().again = { date: today(), words: clip(String(words || "").trim(), 2000) };
  } else if (action === "read") {
    use();
    for (const d of t.drafts) if (d.kind === kind) d.read ||= today();
  } else {
    const v = use();
    if (kind === "post" && !["post", "unpost"].includes(action)) throw new Error("Unknown action");
    track(v, action, what);
  }
  write(slug, "thoughts", data);
  return { id };
}

export function addDraft(slug, id, kind, text) {
  const data = loadThoughts(slug);
  const t = data.thoughts.find((x) => x.id === id && !x.removed);
  if (!t) throw new Error("That thought is not there");
  if (!USES.includes(kind) || !t.as[kind].on) throw new Error(`Thought ${id} is not marked as a ${kind}`);
  const said = String(text || "").trim();
  if (!said) throw new Error("The draft is empty");
  t.drafts.push({ kind, date: today(), text: said.slice(0, 20000), from: t.text });
  delete t.as[kind].again;
  write(slug, "thoughts", data);
}

export function thoughtCounts(data) {
  const live = data.thoughts.filter((t) => !t.removed);
  return {
    all: live.length,
    waiting: live.reduce((n, t) => n + waiting(t).length, 0),
    unread: live.reduce((n, t) => n + USES.filter((u) => t.drafts.filter((d) => d.kind === u).at(-1)?.read === undefined && t.drafts.some((d) => d.kind === u)).length, 0),
  };
}
