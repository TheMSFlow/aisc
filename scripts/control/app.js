/* The focused view: a list of posts, and everything about the one that is open.
   Address: #<slug> or #<slug>/<tab>. */

const $ = (id) => document.getElementById(id);
const h = (x) =>
  String(x ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const TABS = [
  ["points", "Main points"],
  ["comments", "Notes"],
  ["thoughts", "Thoughts"],
  ["visuals", "Visuals"],
  ["notes", "Deck"],
  ["info", "Info"],
];

let posts = [];
let view = "next";
let current = null; // the open post's detail
let tab = "points";

async function get(url) {
  const res = await fetch(url);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || res.statusText);
  return body;
}

let toastTimer;
function toast(text) {
  $("toast").textContent = text;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").hidden = true), 2600);
}

/* ---- list ------------------------------------------------------------- */

const forHim = (p) => p.notes.answered + p.thoughts.unread;

// Queue number order, 1 upwards, so he can work through them in turn;
// drafts (no number yet) come last.
const byNumber = (a, b) => (a.row ?? 999) - (b.row ?? 999);

function listed() {
  const q = $("search").value.trim().toLowerCase();
  const pool =
    view === "next"
      ? // a reply waiting to be read comes first, then the queue
        posts
          .filter((p) => (p.row && p.next) || forHim(p))
          .sort((a, b) => !!forHim(b) - !!forHim(a) || byNumber(a, b))
      : [...posts].sort(byNumber);
  return q ? pool.filter((p) => p.title.toLowerCase().includes(q)) : pool;
}

const many = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/* One line under each post: what is his to read, else what comes next. */
function says(p) {
  const read = [
    p.notes.answered ? `${many(p.notes.answered, "answer")} to read` : "",
    p.thoughts.unread ? `${many(p.thoughts.unread, "draft")} to read` : "",
  ].filter(Boolean);
  const first = read.length ? `<b>${read.join(", ")}</b>` : p.next ? `Next: <b>${h(p.next)}</b>` : "Nothing owed";
  const queued = p.notes.open + p.thoughts.waiting;
  return `${first}${queued ? `. ${queued} waiting for Claude` : ""}`;
}

function drawList() {
  const items = listed();
  $("posts").innerHTML = items.length
    ? items
        .map(
          (p) => `<li><button type="button" data-post="${h(p.slug)}" aria-current="${current?.slug === p.slug}">
            <span class="p-title">${p.row ? `<span class="p-num">${p.row}</span>` : ""}${h(p.title)}</span>
            <span class="p-next">${p.draft ? "Draft. " : ""}${says(p)}</span>
            <span class="ticks" aria-hidden="true">${p.states.map((s) => `<i class="${s}"></i>`).join("")}</span>
          </button></li>`,
        )
        .join("")
    : "<li class='empty'>No post matches that search.</li>";
  const drafts = posts.filter((p) => p.draft).length;
  const made = posts.reduce((n, p) => n + p.videosPosted, 0);
  $("count").textContent = `${posts.length} posts${drafts ? `, ${drafts} in draft` : ""}. ${made} of ${posts.length * 2} videos posted`;
}

/* ---- head ------------------------------------------------------------- */

const day = (iso) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";

function drawHead(p) {
  document.title = `${p.title} | The Awakening control`;
  $("title").textContent = p.title;
  const live = p.assets.live;
  $("head-links").innerHTML =
    `<a href="${h(p.preview)}" target="_blank" rel="noreferrer" title="Needs the local site running">View on this machine</a>` +
    (live
      ? `<a href="${h(live)}" target="_blank" rel="noreferrer">View live</a><button type="button" class="quiet" data-copy="${h(live)}">Copy live link</button>`
      : "");

  const WORD = { done: "done", owed: "not done", part: "partly done", na: "not needed" };
  $("line").innerHTML = p.line
    .map(
      (s) => `<li class="${s.state}${s.next ? " next" : ""}${s.tab === tab && s.key !== "headline" && s.key !== "short" ? " open" : ""}">
        <button type="button" ${s.tab ? `data-tab="${s.tab}"` : "disabled"} aria-label="${h(s.label)}: ${WORD[s.state]}${s.next ? ", next" : ""}">
          <span class="dot"></span><span>${h(s.label)}</span>
          <span class="stop-note">${h(s.note || (s.state === "na" ? "not needed" : s.next ? "next" : ""))}</span>
        </button></li>`,
    )
    .join("");

}

/* ---- the post --------------------------------------------------------- */

function drawPost(p) {
  const links = (title, list, none) =>
    `<h3>${title}</h3>` +
    (list.length
      ? `<ul>${list.map((l) => `<li><a href="#${h(l.slug)}">${h(l.title)}</a></li>`).join("")}</ul>`
      : `<p>${none}</p>`);
  $("post").innerHTML =
    `<p class="standfirst">${h(p.description)}</p>` +
    (p.image ? `<img class="lead" src="${h(p.image)}" alt="${h(p.imageAlt)}">` : "") +
    `<div class="body">${p.html}</div>` +
    `<div class="related">${links("This post links to", p.linksOut, "No other post.")}${links("Linked from", p.linksIn, "No other post.")}</div>`;
  $("post").scrollTop = 0;
}

/* ---- notes on passages ------------------------------------------------ */

/* The part of the reading column a note can be put on: summary and body. */
const readable = () => [$("post").querySelector(".standfirst"), $("post").querySelector(".body")].filter(Boolean);

function textNodes() {
  const out = [];
  let at = 0;
  for (const root of readable()) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      out.push({ node, start: at, end: at + node.length });
      at += node.length;
    }
  }
  return out;
}

const wholeText = (nodes) => nodes.map((n) => n.node.data).join("");

/* Where a note's words are now. Words around them pick between repeats. */
function locate(text, note) {
  let best = -1;
  let score = -1;
  for (let i = text.indexOf(note.quote); i !== -1; i = text.indexOf(note.quote, i + 1)) {
    const before = text.slice(Math.max(0, i - note.prefix.length), i);
    const after = text.slice(i + note.quote.length, i + note.quote.length + note.suffix.length);
    const s = (before === note.prefix ? 1 : 0) + (after === note.suffix ? 1 : 0);
    if (s > score) [best, score] = [i, s];
  }
  return best;
}

function wrap(start, length, id, cls) {
  const end = start + length;
  for (const n of textNodes()) {
    if (n.end <= start || n.start >= end) continue;
    const from = Math.max(start, n.start) - n.start;
    const to = Math.min(end, n.end) - n.start;
    if (!n.node.data.slice(from, to).trim()) continue;
    let piece = n.node;
    if (from) piece = piece.splitText(from);
    if (to - from < piece.length) piece.splitText(to - from);
    const mark = document.createElement("mark");
    mark.className = cls;
    mark.dataset.note = id;
    piece.replaceWith(mark);
    mark.append(piece);
  }
}

let missing = new Set(); // notes whose passage is no longer in the post

function paintNotes() {
  $("post").querySelectorAll("mark[data-note]").forEach((m) => {
    const parent = m.parentNode;
    m.replaceWith(...m.childNodes);
    parent.normalize();
  });
  missing = new Set();
  const marked = current.desk.notes.filter((n) => n.quote);
  if (picked) marked.push({ ...picked, id: "new", state: "picking" });
  for (const note of marked) {
    const at = locate(wholeText(textNodes()), note);
    if (at === -1) missing.add(note.id);
    else wrap(at, note.quote.length, note.id, note.state);
  }
}

/* A selection waiting to become a note. */
let picked = null;
let selected = null;

function readSelection() {
  const sel = getSelection();
  if (!current || !sel.rangeCount || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  const nodes = textNodes();
  // Offsets of the first and last selected characters inside the readable text.
  let start = null;
  let end = null;
  for (const n of nodes) {
    if (!range.intersectsNode(n.node)) continue;
    const from = n.node === range.startContainer ? range.startOffset : 0;
    const to = n.node === range.endContainer ? range.endOffset : n.node.length;
    if (to <= from) continue;
    start ??= n.start + from;
    end = n.start + to;
  }
  if (start === null) return null;
  const text = wholeText(nodes);
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  if (end - start < 2) return null;
  const first = nodes.find((n) => n.end > start).node;
  const heads = [...$("post").querySelectorAll(".body h2, .body h3")].filter(
    (x) => x.contains(first) || x.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
  return {
    quote: text.slice(start, Math.min(end, start + 2000)),
    prefix: text.slice(Math.max(0, start - 40), start),
    suffix: text.slice(end, end + 40),
    section: heads.at(-1)?.textContent || "",
  };
}

function offerNote() {
  selected = readSelection();
  const button = $("add-note");
  button.hidden = !selected;
  if (!selected) return;
  const box = getSelection().getRangeAt(0).getBoundingClientRect();
  button.style.top = `${Math.min(box.bottom + 8, innerHeight - 44)}px`;
  button.style.left = `${Math.max(8, Math.min(box.left, innerWidth - 130))}px`;
}

/* What he is typing is kept on this machine until it is saved. */
const draftKey = (slug) => `awakening-note-${slug}`;
function keepDraft() {
  const box = $("note-text");
  if (!box || !current) return;
  if (box.value || picked) localStorage.setItem(draftKey(current.slug), JSON.stringify({ text: box.value, picked }));
  else localStorage.removeItem(draftKey(current.slug));
}
function draftFor(slug) {
  try {
    return JSON.parse(localStorage.getItem(draftKey(slug))) || {};
  } catch {
    return {};
  }
}

async function noteAction(body, url = "/api/control/note") {
  await flush();
  const slug = current.slug;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug, ...body }),
  });
  const out = await res.json();
  if (!out.ok) return void toast(out.error);
  // the list, the line and the counts all follow from the file
  ({ posts } = await get("/api/control"));
  const detail = await get(`/api/control/post?slug=${encodeURIComponent(slug)}`);
  if (current.slug === slug) {
    current = detail;
    paintNotes();
    drawHead(current);
    drawMade(true);
  }
  drawList();
  return true;
}

function noteItem(n) {
  const passage = n.quote
    ? missing.has(n.id)
      ? `<blockquote class="quoted">${h(n.quote)}</blockquote><p class="small">This passage has changed since the note.</p>`
      : `<button type="button" class="quoted" data-show="${n.id}">${h(n.quote)}</button>`
    : `<p class="small">On the whole post</p>`;
  const replies = n.replies
    .map((r) => `<div class="reply"><b>${r.by === "agent" ? "Agent" : "You"}, ${day(r.date)}</b>${h(r.text)}</div>`)
    .join("");
  const act = (action, label) => `<button type="button" class="quiet" data-note-act="${action}" data-id="${n.id}">${label}</button>`;
  const foot = {
    open: `<span class="state">Waiting for the agent</span>${act("edit", "Edit")}${act("remove", "Remove")}`,
    answered: `<span class="state yours">Answered, for you to close</span>${act("reopen", "Send back")}${act("close", "Close")}`,
    closed: `<span class="state">Closed ${day(n.closed)}</span>${act("reopen", "Reopen")}`,
  }[n.state];
  return `<li id="note-${n.id}">${passage}<p class="note-text">${h(n.text)}</p>${replies}<div class="note-foot">${foot}</div></li>`;
}

/* ---- his thoughts ------------------------------------------------------ */

const USE = { post: "Extra post", video: "Extra video" };

/* A posting record list with its form, shared by every kind of thing posted. */
function postings(posts, key, attrs) {
  const links = posts
    .map(
      (x, i) => `<li><span class="grow">Posted ${day(x.date)}${x.url ? `, <a href="${h(x.url)}" target="_blank" rel="noreferrer">${h(site(x.url))}</a>` : ", no link"}</span>
        <button type="button" class="quiet" ${attrs} data-act="unpost" data-index="${i}">Remove</button></li>`,
    )
    .join("");
  const form =
    adding === key
      ? `<form class="posted-form" ${attrs} data-posted>
          <label>Day posted <input type="date" name="date" value="${todayISO()}" required></label>
          <label class="wide">Link <input type="url" name="url" placeholder="https://"></label>
          <div class="write-foot"><button type="button" class="btn" data-add="">Cancel</button><button type="submit" class="main-btn">Save</button></div>
        </form>`
      : `<button type="button" class="btn" data-add="${key}">${posts.length ? "Add another link" : "Mark as posted"}</button>`;
  return `${links ? `<ul class="records">${links}</ul>` : ""}<div class="post-it">${form}</div>`;
}

function steps(v, attrs) {
  const step = (label, done, action) =>
    `<button type="button" class="step${done ? " done" : ""}" aria-pressed="${!!done}" ${attrs} data-act="${done ? `un${action}` : action}" title="${done ? "Press to undo" : `Mark as ${action} today`}">
      <span>${label}</span><small>${done ? shortDay(done) : "not yet"}</small></button>`;
  return `<div class="steps">${step("Recorded", v.recorded, "recorded")}${step("Edited", v.edited, "edited")}</div>`;
}

function useBlock(t, kind) {
  const use = t.as[kind];
  const draft = t.drafts.filter((d) => d.kind === kind).at(-1);
  if (!use.on && !draft && !use.posts.length) return "";
  const attrs = `data-thought-use="${kind}" data-id="${t.id}"`;
  let words;
  if (draft) {
    words = `<div class="reply"><b>${kind === "post" ? "Drafted post" : "Drafted main points"}, ${day(draft.date)}${draft.from !== t.text ? ". You have changed your words since" : ""}</b>${h(draft.text)}</div>
      <div class="note-foot">
        <span class="state${draft.read ? "" : " yours"}">${use.again ? "Waiting for a new draft" : draft.read ? "Read" : "For you to read"}</span>
        ${draft.read ? "" : `<button type="button" class="quiet" ${attrs} data-thought-act="read">Mark as read</button>`}
        <button type="button" class="quiet" data-copy-draft="${t.id}" data-kind="${kind}">Copy</button>
        ${use.again || !use.on ? "" : `<button type="button" class="quiet" ${attrs} data-thought-act="again">Draft again</button>`}
      </div>`;
  } else {
    words = use.on ? `<p class="small">Waiting for a draft.</p>` : "";
  }
  const key = `t${t.id}-${kind}`;
  const tracking = `data-id="${t.id}" data-thought-track="${kind}"`;
  return `<section class="use"><h4>${USE[kind]}</h4>${words}
    ${kind === "video" ? steps(use, tracking) : ""}
    ${postings(use.posts, key, tracking)}</section>`;
}

function thought(t) {
  const id = t?.id ?? "";
  const toggle = (kind) =>
    `<label><input type="checkbox" data-thought-mark="${kind}" ${t?.as[kind].on ? "checked" : ""}> ${USE[kind]}</label>`;
  return `<li class="thought" data-thought="${id}">
    <textarea aria-label="${id ? "Your thought" : "A new thought"}" placeholder="Write what you think about this. It is kept as you write it." data-words>${h(t?.text || "")}</textarea>
    <div class="thought-foot"${id ? "" : " hidden"}>
      ${toggle("post")}${toggle("video")}
      <span class="saved" aria-live="polite">${id ? `Saved ${day(t.updated)}` : ""}</span>
      <button type="button" class="quiet" data-thought-remove>Remove</button>
    </div>
    ${t ? useBlock(t, "post") + useBlock(t, "video") : ""}
  </li>`;
}

/* ---- saving as he types ---- */

let saving = Promise.resolve(); // one save at a time, in order
const timers = new Map();

function saveWords(box) {
  const item = box.closest("[data-thought]");
  const slug = current.slug;
  clearTimeout(timers.get(box));
  timers.delete(box);
  saving = saving.then(async () => {
    const text = box.value;
    const label = item.querySelector(".saved");
    if (!text.trim() || box.dataset.saved === text) return;
    try {
      const res = await fetch("/api/control/thought", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: text.length < 15000,
        body: JSON.stringify({ slug, action: "save", id: Number(item.dataset.thought) || 0, text }),
      });
      const out = await res.json();
      if (!out.ok) throw new Error(out.error);
      box.dataset.saved = text;
      item.dataset.thought = out.id;
      item.querySelector(".thought-foot").hidden = false;
      label.textContent = "Saved";
      if (current.slug === slug) {
        const mine = current.thoughts.find((t) => t.id === out.id);
        if (mine) mine.text = text;
        else {
          // the first save of a new one: bring in what the server made of it
          ({ thoughts: current.thoughts } = await get(`/api/control/post?slug=${encodeURIComponent(slug)}`));
          ({ posts } = await get("/api/control"));
          $("another-thought").hidden = false;
          drawList();
        }
      }
    } catch (e) {
      item.querySelector(".thought-foot").hidden = false;
      label.textContent = "Not saved";
      toast(`Your words are not saved: ${e.message}`);
    }
  });
  return saving;
}

/* Every unsaved box, saved now. */
const flush = () => Promise.all([...timers.keys()].map(saveWords)).then(() => saving);

/* ---- what has been made ----------------------------------------------- */

const size = (n) => (n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
const none = (text) => `<p class="none">${text}</p>`;
const fileOf = (a, kind) => a.files.find((f) => f.kind === kind);
const assetURL = (a, f) => `/asset/${encodeURIComponent(a.slug)}/${encodeURIComponent(f.name)}`;
const openBtn = (f) => `<button type="button" class="btn" data-open="${h(f.name)}">Open ${h(f.ext.slice(1))}</button>`;

function picture(a, kind, missing) {
  const f = fileOf(a, kind);
  if (!f) return none(missing);
  return `<img src="${h(assetURL(a, f))}" alt="The ${kind} for this post" data-zoom><p class="small">${h(f.name)}, ${size(f.size)}</p>`;
}

const rows = (list) =>
  (list || []).map((r) => `<div class="row"><b>${h(r.label || r.head)}</b><span>${h(r.body)}</span></div>`).join("");

// The title slide carries no words of its own: the deck takes the post's title.
function deck(spec, title) {
  return spec.slides
    .map((s, i) => {
      const section = s.section ? spec.sections?.[s.section - 1]?.name : "";
      return `<div class="slide${s.type === "title" || s.type === "close" ? " dark" : ""}">
        <span class="slide-n">Slide ${i + 1}${section ? `, ${h(section)}` : ""}</span>
        ${s.headline || s.line || s.type === "title" ? `<h4>${h(s.headline || s.line || title)}</h4>` : ""}
        ${s.quote || s.standfirst ? `<p>${h(s.quote || s.standfirst)}</p>` : ""}
        ${rows(s.rows)}</div>`;
    })
    .join("");
}

const heading = (text) => `<h3>${text}</h3>`;

function facts(p) {
  const list = [
    ["Status", p.draft ? "Draft" : `Published ${day(p.date)}`],
    ["Updated", p.updated ? day(p.updated) : ""],
    ["Theme", p.theme],
    ["Length", `${p.words} words`],
    ["Queue", p.row ? `Number ${p.row}` : "Not in the queue"],
    ["Search term", p.query],
  ].filter(([, v]) => v);
  return `<dl class="facts">${list.map(([k, v]) => `<dt>${k}</dt><dd>${h(v)}</dd>`).join("")}</dl>`;
}

const VIDEO = {
  long: { name: "Long video", rule: "10 minutes or more" },
  short: { name: "Short video", rule: "Under 3 minutes" },
};
const todayISO = () => new Date().toLocaleDateString("en-CA");
const shortDay = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const site = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

let adding = null; // the video whose "posted" form is open

function video(p, kind) {
  const v = p.videos[kind];
  const words = VIDEO[kind];
  const deckReady = p.line.find((s) => s.key === "notes").state === "done";
  const from = kind === "long" ? (deckReady ? "Recorded from the deck." : "The deck is not built yet.") : "Spoken from the main points.";
  return `<section class="video">
    <h4>${words.name}</h4>
    <p class="small">${words.rule}. ${from}</p>
    ${steps(v, `data-video="${kind}"`)}
    ${postings(v.posts, kind, `data-video="${kind}"`)}
  </section>`;
}

const videos = (p) => video(p, "long") + video(p, "short");

function shared(p) {
  return `<ul class="records">${p.shared
    .map((x) => {
      const key = `share-${x.key}`;
      const can = p.row && !p.draft;
      const form =
        adding === key
          ? `<form class="posted-form" data-share="${x.key}">
              <label>Day posted <input type="date" name="date" value="${x.date || todayISO()}" required></label>
              <label class="wide">Link <input type="url" name="url" value="${h(x.url)}" placeholder="https://"></label>
              <div class="write-foot">${x.date ? `<button type="button" class="quiet" data-unshare="${x.key}">Clear this record</button>` : ""}<button type="button" class="btn" data-add="">Cancel</button><button type="submit" class="main-btn">Save</button></div>
            </form>`
          : "";
      return `<li class="shared-row"><span class="what">${h(x.label)}</span><span class="grow">${x.date ? `Posted ${day(x.date)}` : "Not posted"}</span>
        ${x.url ? `<a class="btn" href="${h(x.url)}" target="_blank" rel="noreferrer">See post</a>` : ""}
        ${can && adding !== key ? `<button type="button" class="${x.date ? "quiet" : "btn"}" data-add="${key}">${x.date ? "Change" : "Mark as posted"}</button>` : ""}
        ${form}</li>`;
    })
    .join("")}</ul>${p.draft ? `<p class="small" style="margin-top:8px">A draft is never shared: its link does not exist yet.</p>` : p.row ? "" : `<p class="small" style="margin-top:8px">This post is not in the queue in DISTRIBUTION_LOG.md, so a share cannot be recorded.</p>`}`;
}

/* Recorded in DISTRIBUTION_LOG.md, the same cells the queue has always used. */
async function share(platform, value) {
  const res = await fetch("/api/post", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ n: current.row, platform, ...value }),
  });
  const out = await res.json();
  if (!out.ok) return void toast(out.error);
  adding = null;
  const slug = current.slug;
  ({ posts } = await get("/api/control"));
  current = await get(`/api/control/post?slug=${encodeURIComponent(slug)}`);
  paintNotes();
  drawHead(current);
  drawMade(true);
  drawList();
  return true;
}

function files(p) {
  const a = p.assets;
  if (!a.files.length) return none("Nothing built for this post yet.");
  return `<ul class="records">${a.files
    .map((f) => `<li><span class="grow">${h(f.name)}<br><span class="small">${size(f.size)}</span></span>${openBtn(f)}</li>`)
    .join("")}</ul>`;
}

const PANES = {
  thoughts(p) {
    const waitingNow = p.thoughts.reduce((n, t) => n + t.waiting.length, 0);
    const mine = [...p.thoughts].sort((a, b) => b.id - a.id);
    return `${waitingNow ? `<p class="small" style="margin-bottom:10px">When you are ready, tell Claude “draft my thoughts”.</p>` : ""}
      <ul class="thoughts">${thought(null)}${mine.map(thought).join("")}</ul>
      <button type="button" class="btn" id="another-thought" hidden>New thought</button>`;
  },
  comments(p) {
    const draft = draftFor(p.slug);
    const order = { answered: 0, open: 1 };
    const live = p.desk.notes.filter((n) => n.state !== "closed").sort((a, b) => order[a.state] - order[b.state] || a.id - b.id);
    const closed = p.desk.notes.filter((n) => n.state === "closed");
    const waiting = live.filter((n) => n.state === "open").length;
    return `<form class="write" id="write">
        ${picked ? `<blockquote class="quoted">${h(picked.quote)}</blockquote>` : ""}
        <textarea id="note-text" aria-label="Your note" placeholder="${picked ? "What about this passage?" : "A note on the whole post. Highlight words in the post to note a passage."}">${h(draft.text || "")}</textarea>
        <div class="write-foot"><button type="button" class="btn" id="cancel-note">Cancel</button><button type="submit" class="main-btn">Save note</button></div>
      </form>
      ${waiting ? `<p class="small" style="margin-bottom:10px">When you are ready, tell Claude “pick up my notes”.</p>` : ""}
      ${live.length ? `<ul class="notes">${live.map(noteItem).join("")}</ul>` : ""}
      ${closed.length ? `<details class="closed-notes"><summary>${closed.length} closed</summary><ul class="notes">${closed.map(noteItem).join("")}</ul></details>` : ""}
      <div class="review"><span>${p.desk.reviewed ? `Reviewed ${day(p.desk.reviewed)}` : "Not marked as reviewed"}</span>
        <button type="button" class="btn" data-review="${p.desk.reviewed ? "unreviewed" : "reviewed"}">${p.desk.reviewed ? "Undo" : "Mark as reviewed"}</button></div>`;
  },
  points(p) {
    return (
      heading("Main idea") +
      `<p class="idea">${h(p.description)}</p>` +
      heading("High points") +
      (p.points.length
        ? `<ol class="points">${p.points.map((t, i) => `<li><button type="button" data-point="${i}">${h(t)}</button></li>`).join("")}</ol>`
        : none("This post has no section headings."))
    );
  },
  visuals(p) {
    const words = p.headline
      ? `<div class="headline"><strong>${h(p.headline.headline)}</strong>${p.headline.subhead ? `<p>${h(p.headline.subhead)}</p>` : ""}<p class="small">Cover headline on record</p></div>`
      : `<div class="headline">${none("No cover headline on record. It is approved as text before the cover is built.")}</div>`;
    const noGraphic = p.line.find((s) => s.key === "infographic").state === "na";
    return (
      words +
      heading("Cover") +
      picture(p.assets, "cover", "No cover built yet.") +
      heading("Infographic") +
      (noGraphic ? none("This post has no structure worth an infographic.") : picture(p.assets, "infographic", "No infographic built yet."))
    );
  },
  notes(p) {
    const a = p.assets;
    const f = fileOf(a, "notes");
    if (!a.notes?.slides && !f) return none("No session notes deck built yet. The long video is recorded from it.");
    return (f ? `<p style="margin-bottom:14px">${openBtn(f)}</p>` : "") +
      (a.notes?.slides ? deck(a.notes, p.title) : none("The deck file is built. Its text source is not in content/sources."));
  },
  info(p) {
    const flags = p.flags.length
      ? `<ul class="flags">${p.flags.map((f) => `<li><b>${h(f.title)}.</b>${h(f.detail.replace(/`/g, ""))}</li>`).join("")}</ul>`
      : "";
    return flags + videos(p) + heading("Shared") + shared(p) + heading("Details") + facts(p) + heading("Files") + files(p);
  },
};

function drawMade(stay) {
  const at = $("made-body").scrollTop;
  const waiting = current.desk.notes.filter((n) => n.state !== "closed").length;
  const tally = { comments: waiting, thoughts: current.thoughts.length, info: current.flags.length };
  $("made-tabs").innerHTML = TABS.map(
    ([id, label]) => `<button type="button" role="tab" data-tab="${id}" aria-selected="${id === tab}">${label}${tally[id] ? ` (${tally[id]})` : ""}</button>`,
  ).join("");
  $("made-body").innerHTML = PANES[tab](current);
  $("made-body").scrollTop = stay ? at : 0;
}

/* ---- across all posts -------------------------------------------------- */

const PANEL = [["overview", "Overview"], ["pipeline", "Pipeline"], ["coverage", "Coverage"]];
let all = null;
let panelTab = "overview";

const openPost = (p) => `<button type="button" class="open-post" data-open-post="${h(p.slug)}">${h(p.title)}</button>`;

function table(list, extra) {
  return `<div class="table-wrap"><table class="all">
    <thead><tr><th>Post</th><th>Theme</th><th>For</th><th class="num">Words</th><th class="num">Links in</th><th class="num">Out</th><th>${extra}</th></tr></thead>
    <tbody>${list
      .map(
        (p) => `<tr><td>${openPost(p)}<br><span class="small">${day(p.date)}</span></td><td>${h(p.theme)}</td>
          <td>${h(p.audiences.join(", "))}<br><span class="small">${h(p.industries.join(", "))}</span></td>
          <td class="num${p.words < 1000 ? " weak" : ""}">${p.words}</td>
          <td class="num${!p.linksIn && extra === "Shared" ? " weak" : ""}">${p.linksIn}</td>
          <td class="num">${p.linksOut}</td>
          <td>${extra === "Shared" ? h(p.shared.join(" ")) || "<span class='small'>not yet</span>" : h(p.stale)}</td></tr>`,
      )
      .join("")}</tbody></table></div>`;
}

const PANELS = {
  overview(o) {
    const LEVEL = { high: "Blocking", med: "Check", low: "Tidy" };
    const figure = (n, label) => `<div><b>${n}</b><span>${label}</span></div>`;
    return `<div class="figures">
        ${figure(o.published.length, "published")}${figure(o.drafts.length, "in draft")}${figure(o.setsDone, "asset sets done")}${figure(o.postsLive, "shares recorded")}${figure(o.missed.length, "publish slots missed")}
      </div>
      <h3>Share next on ${h(o.pace)}</h3>
      ${o.postNext ? `<p>${openPost(o.postNext)}, number ${o.postNext.row} in the queue. Its assets are built.</p>` : none("No post with all its assets is waiting.")}
      <h3>Publishing pace</h3>
      <p>${o.lastPublish ? `Last published ${day(o.lastPublish)}, ${many(o.sinceLast, "day")} ago.` : "Nothing published yet."} The pace is Monday, Wednesday and Friday.</p>
      ${o.missed.length ? `<p class="small">Missed: ${o.missed.map(day).join(", ")}</p>` : ""}
      <h3>Findings</h3>
      ${o.findings.length ? `<ul class="flags">${o.findings.map((f) => `<li><b>${LEVEL[f.level]}</b>${h(f.title)}. <span class="small">${h(f.detail.replace(/`/g, ""))}</span></li>`).join("")}</ul>` : none("The log matches what is on disk.")}`;
  },
  pipeline(o) {
    return `<h3>In draft, stalest ground first</h3>
      ${o.drafts.length ? table(o.drafts, "Days quiet") : none("No drafts are banked.")}
      <h3>Published</h3>${table(o.published, "Shared")}`;
  },
  coverage(o) {
    return Object.entries(o.coverage)
      .map(([name, list]) => {
        const max = Math.max(1, ...list.map((x) => x.count));
        return `<h3>${name}</h3>${list
          .map(
            (x) => `<div class="bar-row"><span>${h(x.label)}</span><span class="track"><i style="width:${(x.count / max) * 100}%"></i></span><span>${x.count}</span>
              <span class="${x.age === null || x.age > 28 ? "weak" : ""}">${x.age === null ? "never published" : `${many(x.age, "day")} ago`}</span></div>`,
          )
          .join("")}`;
      })
      .join("");
  },
};

function drawPanel() {
  $("panel-tabs").innerHTML = PANEL.map(
    ([id, label]) => `<button type="button" role="tab" data-panel="${id}" aria-selected="${id === panelTab}">${label}${id === "overview" && all.findings.length ? ` (${all.findings.length})` : ""}</button>`,
  ).join("");
  $("panel-body").innerHTML = PANELS[panelTab](all);
  $("panel-body").scrollTop = 0;
}

async function openPanel() {
  all = await get("/api/control/overview");
  drawPanel();
  if (!$("panel").open) $("panel").showModal();
}

/* ---- opening ---------------------------------------------------------- */

function address() {
  const [slug, pane] = decodeURIComponent(location.hash.slice(1)).split("/");
  return { slug, pane: PANES[pane] ? pane : null };
}

let asked = 0;
async function route() {
  await flush(); // nothing typed is left behind
  let { slug, pane } = address();
  if (!posts.some((p) => p.slug === slug)) slug = (listed()[0] || posts[0])?.slug;
  if (!slug) {
    $("title").textContent = "No blog posts yet";
    return;
  }
  const mine = ++asked;
  const changed = current?.slug !== slug;
  if (changed) {
    const detail = await get(`/api/control/post?slug=${encodeURIComponent(slug)}`);
    if (mine !== asked) return;
    current = detail;
    adding = null;
    picked = draftFor(slug).picked || null;
    selected = null;
    $("add-note").hidden = true;
  }
  // The tab he is on stays as he moves between posts.
  tab = pane || tab;
  drawHead(current);
  if (changed) {
    drawPost(current);
    paintNotes();
    drawList();
    $("posts").querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
  }
  drawMade();
}

function setView(next) {
  view = next;
  $("tab-next").setAttribute("aria-selected", next === "next");
  $("tab-all").setAttribute("aria-selected", next === "all");
  drawList();
}

function fold(folded) {
  $("work").classList.toggle("folded", folded);
  const label = folded ? "Expand the list" : "Minimize the list";
  $("fold").title = label;
  $("fold").setAttribute("aria-label", label);
  $("fold").setAttribute("aria-expanded", !folded);
  localStorage.setItem("awakening-folded", folded ? "1" : "");
}

document.addEventListener("click", async (e) => {
  const t = e.target;
  if (t.id === "add-note" && selected) {
    picked = selected;
    const typed = draftFor(current.slug).text || "";
    localStorage.setItem(draftKey(current.slug), JSON.stringify({ text: typed, picked }));
    $("add-note").hidden = true;
    getSelection().removeAllRanges();
    paintNotes();
    history.replaceState(null, "", `#${current.slug}/comments`);
    await route();
    return $("note-text").focus();
  }
  if (t.id === "cancel-note") {
    picked = null;
    localStorage.removeItem(draftKey(current.slug));
    paintNotes();
    return drawMade(true);
  }
  const show = t.closest("[data-show]");
  if (show) {
    const marks = $("post").querySelectorAll(`mark[data-note="${show.dataset.show}"]`);
    marks.forEach((m) => m.classList.add("lit"));
    setTimeout(() => marks.forEach((m) => m.classList.remove("lit")), 1800);
    return marks[0]?.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  const mark = t.closest(".post mark[data-note]");
  if (mark && getSelection().isCollapsed && mark.dataset.note !== "new") {
    history.replaceState(null, "", `#${current.slug}/comments`);
    await route();
    const item = $(`note-${mark.dataset.note}`);
    item?.closest("details")?.setAttribute("open", "");
    return item?.scrollIntoView({ block: "center" });
  }
  const act = t.closest("[data-note-act]");
  if (act) {
    const { noteAct: action, id } = act.dataset;
    const note = current.desk.notes.find((n) => n.id === Number(id));
    let text;
    if (action === "edit") text = prompt("Your note", note.text);
    if (action === "reopen") text = prompt("What is still wrong? (You can leave this empty.)", "");
    if (text === null) return;
    if (action === "remove" && !confirm("Remove this note from the post?")) return;
    return void (await noteAction({ action, id: Number(id), text }));
  }
  if (t.id === "another-thought") {
    await flush();
    current = await get(`/api/control/post?slug=${encodeURIComponent(current.slug)}`);
    drawMade();
    return $("made-body").querySelector("[data-words]").focus();
  }
  if (t.closest("[data-thought-remove]")) {
    await flush();
    const id = Number(t.closest("[data-thought]").dataset.thought);
    if (!confirm("Remove this thought from the post?")) return;
    return void (await noteAction({ action: "remove", id }, "/api/control/thought"));
  }
  const acting = t.closest("[data-thought-act]");
  if (acting) {
    const { thoughtAct: action, thoughtUse: kind, id } = acting.dataset;
    const words = action === "again" ? prompt("What should be different? (You can leave this empty.)", "") : "";
    if (words === null) return;
    return void (await noteAction({ action, kind, words, id: Number(id) }, "/api/control/thought"));
  }
  const copying = t.closest("[data-copy-draft]");
  if (copying) {
    const mine = current.thoughts.find((x) => x.id === Number(copying.dataset.copyDraft));
    const draft = mine.drafts.filter((d) => d.kind === copying.dataset.kind).at(-1);
    return void (await navigator.clipboard.writeText(draft.text).then(
      () => toast("Draft copied"),
      () => toast("The draft could not be copied"),
    ));
  }
  const tracked = t.closest("[data-act][data-thought-track]");
  if (tracked) {
    const { thoughtTrack: kind, act: action, index, id } = tracked.dataset;
    if (action === "unpost" && !confirm("Remove this posting record?")) return;
    return void (await noteAction({ kind, action, id: Number(id), index: Number(index) }, "/api/control/thought"));
  }
  const add = t.closest("[data-add]");
  if (add) {
    adding = add.dataset.add || null;
    drawMade(true);
    return $("made-body").querySelector(".posted-form input[name=url]")?.focus();
  }
  const unshare = t.closest("[data-unshare]");
  if (unshare) {
    if (!confirm("Clear the record that this was posted?")) return;
    return void (await share(unshare.dataset.unshare, { clear: true }));
  }
  if (t.id === "open-panel") return openPanel();
  if (t.id === "close-panel" || t === $("panel")) return $("panel").close();
  const panelPick = t.closest("[data-panel]");
  if (panelPick) {
    panelTab = panelPick.dataset.panel;
    return drawPanel();
  }
  const go = t.closest("[data-open-post]");
  if (go) {
    $("panel").close();
    return void (location.hash = go.dataset.openPost);
  }
  const step = t.closest("[data-act][data-video]");
  if (step) {
    const { video: kind, act: action, index } = step.dataset;
    if (action === "unpost" && !confirm("Remove this posting record?")) return;
    return void (await noteAction({ kind, action, index: Number(index) }, "/api/control/video"));
  }
  const review = t.closest("[data-review]");
  if (review) return void (await noteAction({ action: review.dataset.review }));

  const post = t.closest("[data-post]");
  if (post) return void (location.hash = post.dataset.post);
  const pane = t.closest("[data-tab]");
  if (pane && current) {
    history.replaceState(null, "", `#${current.slug}/${pane.dataset.tab}`);
    return route();
  }
  if (t.id === "tab-next") return setView("next");
  if (t.id === "tab-all") return setView("all");
  if (t.closest("#fold")) return fold(!$("work").classList.contains("folded"));
  const point = t.closest("[data-point]");
  if (point) {
    // jump the reading column to that section
    const at = $("post").querySelectorAll("h2")[Number(point.dataset.point)];
    return at?.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  if (t.matches("[data-zoom], .post .lead")) {
    $("zoom-img").src = t.src;
    return $("zoom").showModal();
  }
  if (t.closest("#zoom")) return $("zoom").close();
  const copy = t.closest("[data-copy]");
  if (copy) {
    await navigator.clipboard.writeText(copy.dataset.copy).then(
      () => toast("Live link copied"),
      () => toast("The link could not be copied"),
    );
    return;
  }
  const open = t.closest("[data-open]");
  if (open) {
    const res = await fetch("/api/open", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: current.slug, name: open.dataset.open }),
    });
    const body = await res.json();
    toast(body.ok ? `Opening ${open.dataset.open}` : body.error);
  }
});

$("search").addEventListener("input", drawList);

$("post").addEventListener("mouseup", () => setTimeout(offerNote));
$("post").addEventListener("touchend", () => setTimeout(offerNote, 300));
$("post").addEventListener("keyup", offerNote);
$("post").addEventListener("scroll", () => ($("add-note").hidden = true));
document.addEventListener("selectionchange", () => getSelection().isCollapsed && ($("add-note").hidden = true));
// Keep the selection while the button is pressed.
$("add-note").addEventListener("mousedown", (e) => e.preventDefault());

document.addEventListener("input", (e) => e.target.id === "note-text" && keepDraft());
document.addEventListener("keydown", (e) => {
  if (e.target.id === "note-text" && e.key === "Enter" && (e.ctrlKey || e.metaKey)) $("write").requestSubmit();
});
document.addEventListener("input", (e) => {
  if (!e.target.matches("[data-words]")) return;
  const box = e.target;
  const label = box.closest("[data-thought]").querySelector(".saved");
  label.textContent = box.value.trim() ? "Saving" : "Empty, so not saved";
  clearTimeout(timers.get(box));
  timers.set(box, setTimeout(() => saveWords(box), 900));
});
document.addEventListener("focusout", (e) => e.target.matches("[data-words]") && timers.has(e.target) && saveWords(e.target));
addEventListener("beforeunload", () => void flush());
document.addEventListener("change", async (e) => {
  const kind = e.target.dataset?.thoughtMark;
  if (!kind) return;
  await flush();
  const id = Number(e.target.closest("[data-thought]").dataset.thought);
  await noteAction({ action: "use", kind, id }, "/api/control/thought");
});
document.addEventListener("submit", async (e) => {
  const form = e.target;
  if (form.matches("[data-share]")) {
    e.preventDefault();
    const value = Object.fromEntries(new FormData(form));
    if (await share(form.dataset.share, value)) toast("Recorded in the distribution log");
    return;
  }
  if (form.matches("[data-posted]")) {
    e.preventDefault();
    const { date, url } = Object.fromEntries(new FormData(form));
    const { video: own, thoughtTrack: extra, id } = form.dataset;
    const open = adding;
    adding = null;
    const done = own
      ? await noteAction({ kind: own, action: "post", date, url }, "/api/control/video")
      : await noteAction({ kind: extra, id: Number(id), action: "post", date, url }, "/api/control/thought");
    if (done) return toast("Posting recorded");
    adding = open; // the form stays as typed
    return;
  }
  if (e.target.id !== "write") return;
  e.preventDefault();
  const text = $("note-text").value.trim();
  if (!text) return toast("Write the note first");
  const passage = picked;
  picked = null;
  localStorage.removeItem(draftKey(current.slug));
  if (!(await noteAction({ action: "add", text, ...passage }))) {
    // nothing is lost if saving failed
    picked = passage;
    localStorage.setItem(draftKey(current.slug), JSON.stringify({ text, picked }));
    return drawMade(true);
  }
  toast("Note saved");
});
addEventListener("hashchange", () => route().catch((e) => toast(e.message)));

(async () => {
  try {
    ({ posts } = await get("/api/control"));
    fold(!!localStorage.getItem("awakening-folded"));
    drawList();
    await route();
  } catch (e) {
    $("title").textContent = "The control could not read the posts";
    $("post").innerHTML = `<p>${h(e.message)}</p>`;
  }
})();
