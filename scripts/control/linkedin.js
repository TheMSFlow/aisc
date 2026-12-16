/* The LinkedIn idea bank: his ideas, and every piece of content proposed or
   drafted outside the blog, by kind. Saving changes the piece in its own file;
   deleting removes it from its file. Address: #<tab> or #<tab>/<id>. */

const $ = (id) => document.getElementById(id);
const h = (x) =>
  String(x ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

let data = { tabs: [], kinds: [], items: [] };
let tab = "posts";
let project = ""; // "" = every project
let open = null; // the open item's id, or "new" for a new idea
let dirty = false;

async function load() {
  const res = await fetch("/api/linkedin/bank");
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || res.statusText);
  data = body;
}

async function send(url, body) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const out = await res.json();
  if (!out.ok) throw new Error(out.error || "Not saved");
  return out;
}

let toastTimer;
function toast(text) {
  $("toast").textContent = text;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").hidden = true), 2800);
}

const clean = (t) => String(t || "").replace(/\s+/g, " ").trim();
const inTab = () => data.items.filter((i) => i.tab === tab);
const item = (id) => data.items.find((i) => i.id === id);

/* ---- list ---- */

function drawTabs() {
  $("tabs").innerHTML = data.tabs
    .map((t) => `<button role="tab" type="button" data-tab="${t.key}" aria-selected="${t.key === tab}">${h(t.label)}<span>${t.count}</span></button>`)
    .join("");
  const projects = [...new Set(inTab().map((i) => i.project))];
  if (!projects.includes(project)) project = "";
  $("filters").innerHTML =
    projects.length > 1
      ? [["", "All"], ...projects.map((p) => [p, p])]
          .map(([key, label]) => `<button type="button" data-project="${h(key)}" aria-pressed="${key === project}">${h(label)}</button>`)
          .join("")
      : "";
  $("add-idea").hidden = tab !== "ideas";
  const total = data.items.length;
  $("count").textContent = `${total} ${total === 1 ? "piece" : "pieces"} of content, outside the blog`;
}

function drawList() {
  const q = $("search").value.trim().toLowerCase();
  const items = inTab().filter(
    (i) => (!project || i.project === project) && (!q || `${i.title} ${i.part} ${i.text || i.words || `${i.what} ${i.source} ${i.place}`}`.toLowerCase().includes(q)),
  );
  if (!items.length) {
    $("items").innerHTML = `<li class="empty">${
      tab === "ideas" && !q ? "No ideas yet. Add the first one above." : tab === "news" && !q ? "No news yet. The news agent adds 3 to 5 stories a day." : "Nothing here matches."
    }</li>`;
    return;
  }
  let last = "";
  $("items").innerHTML = items
    .map((i) => {
      const group = i.project !== last && !project ? `<li class="group-head">${h(i.project)}</li>` : "";
      last = i.project;
      const tags = [
        i.part ? `<span class="p-tag">${h(i.part)}</span>` : "",
        i.posted ? `<span class="p-tag posted">Posted</span>` : "",
      ].join("");
      const sub = i.tab === "ideas" ? clean(i.words).slice(0, 90) : i.tab === "news" ? `${i.source} · ${i.place}${i.position ? " · Your position written" : ""}` : i.snippet;
      return `${group}<li><button type="button" data-item="${h(i.id)}" aria-current="${open === i.id}">
        <span class="p-title">${h(i.title)}${tags}</span>
        ${sub ? `<span class="p-next">${h(sub)}</span>` : ""}
      </button></li>`;
    })
    .join("");
}

/* ---- the open piece ---- */

function blank() {
  const t = data.tabs.find((x) => x.key === tab);
  $("head").innerHTML = `<div class="head-top"><h2>${h(t?.label || "")}</h2></div><div class="where">&nbsp;</div>`;
  $("body").innerHTML = `<div class="blank"><h3>Choose a piece on the left</h3>
    <p>${tab === "news"
      ? "Stories the news agent found, for the Tuesday post. Open one, write your position, and put it on a Tuesday from the Month board. Delete a story and it is gone for good."
      : tab === "ideas"
      ? "Your own ideas: thoughts, stories, viral posts you saw, news and the work you did. Add one with the button on the left."
      : "Open a piece to read it. Change it and save, and the change is made in its own file. Delete it, and it is removed from its file."}</p></div>`;
}

function drawPiece(i) {
  $("head").innerHTML = `<div class="head-top"><h2>${h(i.title)}</h2></div>
    <p class="where">${h(i.project)}${i.part ? ` · ${h(i.part)}` : ""} · <code>${h(i.file)}</code></p>
    ${i.context ? `<p class="context">${h(i.context)}</p>` : ""}<div class="line"></div>`;
  $("body").innerHTML = `
    ${i.readOnly ? `<p class="note-ro">${h(i.readOnly)}</p>` : ""}
    <textarea class="editor" id="text" spellcheck="true" aria-label="The piece" ${i.readOnly ? "readonly" : ""}>${h(i.body)}</textarea>
    ${i.readOnly ? "" : `<div class="bar">
      <button type="button" class="btn-save" id="save" disabled>Save changes</button>
      <span class="dirty" id="dirty" hidden>Not saved</span>
      <span class="grow"></span>
      <button type="button" class="btn-delete" id="delete">Delete this piece</button>
    </div>`}`;
  const text = $("text");
  text.addEventListener("input", () => {
    dirty = text.value !== i.body;
    $("save").disabled = !dirty;
    $("dirty").hidden = !dirty;
  });
  $("save")?.addEventListener("click", async () => {
    try {
      await send("/api/linkedin/piece", { action: "edit", id: i.id, seen: i.text, text: text.value });
      dirty = false;
      await refresh(i);
      toast("Saved in its file");
    } catch (e) {
      toast(e.message);
    }
  });
  $("delete")?.addEventListener("click", async () => {
    const what = i.part ? `the ${i.part.toLowerCase()} of "${i.title}"` : `"${i.title}"`;
    if (!confirm(`Delete ${what}?\n\nIt is removed from ${i.file} and from the bank.`)) return;
    try {
      await send("/api/linkedin/piece", { action: "delete", id: i.id, seen: i.text });
      dirty = false;
      open = null;
      await reload();
      toast("Deleted");
    } catch (e) {
      toast(e.message);
    }
  });
}

function drawIdea(i) {
  const isNew = !i;
  const kind = i?.kind || "";
  $("head").innerHTML = `<div class="head-top"><h2>${isNew ? "A new idea" : h(i.title)}</h2></div>
    <p class="where">${isNew ? "Kept in your words, as you type them" : `${h(i.kind)} · added ${h((i.created || "").slice(0, 10))}${i.updated ? `, changed ${h(i.updated.slice(0, 10))}` : ""}`}</p><div class="line"></div>`;
  $("body").innerHTML = `<form class="idea-form" id="idea">
    <div><div class="kinds" role="group" aria-label="What kind of idea">${data.kinds
      .map((k) => `<button type="button" data-kind="${h(k)}" aria-pressed="${k === kind}">${h(k)}</button>`)
      .join("")}</div></div>
    <label>The idea<textarea class="editor" name="words" required>${h(i?.words || "")}</textarea></label>
    <label>Link <input name="link" type="url" placeholder="Optional: the post or the news story" value="${h(i?.link || "")}"></label>
    <label>Why it worked, or your angle<textarea class="editor small" name="angle">${h(i?.angle || "")}</textarea></label>
    <div class="bar">
      <button type="submit" class="btn-save">${isNew ? "Add the idea" : "Save changes"}</button>
      <span class="grow"></span>
      ${isNew ? "" : `<button type="button" class="btn-delete" id="delete">Delete this idea</button>`}
    </div>
  </form>`;
  let chosen = kind;
  $("idea").querySelectorAll("[data-kind]").forEach((b) =>
    b.addEventListener("click", () => {
      chosen = b.dataset.kind;
      $("idea").querySelectorAll("[data-kind]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      dirty = true;
    }),
  );
  $("idea").addEventListener("input", () => (dirty = true));
  $("idea").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    try {
      const out = await send("/api/linkedin/idea", {
        action: isNew ? "add" : "edit",
        id: i?.id,
        kind: chosen,
        words: f.get("words"),
        link: f.get("link"),
        angle: f.get("angle"),
      });
      dirty = false;
      open = out.id;
      await reload();
      toast(isNew ? "Idea added" : "Saved");
    } catch (e) {
      toast(e.message);
    }
  });
  $("delete")?.addEventListener("click", async () => {
    if (!confirm(`Delete this idea?\n\n"${i.title}"`)) return;
    try {
      await send("/api/linkedin/idea", { action: "delete", id: i.id });
      dirty = false;
      open = null;
      await reload();
      toast("Deleted");
    } catch (e) {
      toast(e.message);
    }
  });
}

function drawFind(i) {
  const day = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  $("head").innerHTML = `<div class="head-top"><h2>${h(i.headline)}</h2></div>
    <p class="where">${h(i.source)}, ${h(day(i.published))} · ${h(i.kind)} · ${h(i.place)} · <a href="${h(i.link)}" target="_blank" rel="noopener noreferrer">Read the story</a></p><div class="line"></div>`;
  $("body").innerHTML = `<form class="idea-form" id="find">
    <label>Your position<textarea class="editor" name="position" placeholder="Where you stand on this, in your words">${h(i.position)}</textarea></label>
    <label>The question you might answer<textarea class="editor small" name="question">${h(i.question)}</textarea></label>
    <label>What happened<textarea class="editor small" name="what">${h(i.what)}</textarea></label>
    <label>Why a leader should care<textarea class="editor small" name="why">${h(i.why)}</textarea></label>
    <label>Headline <input name="headline" value="${h(i.headline)}"></label>
    <div class="bar">
      <button type="submit" class="btn-save">Save changes</button>
      <span class="grow"></span>
      <button type="button" class="btn-delete" id="delete">Delete this story</button>
    </div>
  </form>`;
  $("find").addEventListener("input", () => (dirty = true));
  $("find").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    try {
      await send("/api/linkedin/news", { action: "edit", id: i.id, ...Object.fromEntries(f) });
      dirty = false;
      await reload();
      toast("Saved");
    } catch (e) {
      toast(e.message);
    }
  });
  $("delete").addEventListener("click", async () => {
    if (!confirm(`Delete this story?\n\n"${i.headline}"\n\nIt is removed from the bank for good.`)) return;
    try {
      await send("/api/linkedin/news", { action: "delete", id: i.id });
      dirty = false;
      open = null;
      await reload();
      toast("Deleted");
    } catch (e) {
      toast(e.message);
    }
  });
}

function drawOpen() {
  const i = open === "new" ? null : item(open);
  if (open === "new") return drawIdea(null);
  if (!i) return blank();
  return i.tab === "ideas" ? drawIdea(i) : i.tab === "news" ? drawFind(i) : drawPiece(i);
}

/* After a save, find the piece again: its id changes if its heading did. */
async function refresh(before) {
  await load();
  if (!item(open)) {
    const same = data.items.find((x) => x.file === before.file && x.tab === before.tab && x.part === before.part && x.title === before.title);
    open = same?.id || null;
  }
  draw();
}

async function reload() {
  await load();
  draw();
}

function draw() {
  if (window.boardOn?.()) return;
  drawTabs();
  drawList();
  drawOpen();
  location.replace(`#${tab}${open && open !== "new" ? `/${encodeURIComponent(open)}` : ""}`);
}

const leave = () => !dirty || confirm("You have changes that are not saved. Leave them?");

/* ---- events ---- */

$("tabs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tab]");
  if (!b || !leave()) return;
  dirty = false;
  tab = b.dataset.tab;
  project = "";
  open = null;
  draw();
});
$("filters").addEventListener("click", (e) => {
  const b = e.target.closest("[data-project]");
  if (!b) return;
  project = b.dataset.project;
  drawTabs();
  drawList();
});
$("search").addEventListener("input", drawList);
$("items").addEventListener("click", (e) => {
  const b = e.target.closest("[data-item]");
  if (!b || !leave()) return;
  dirty = false;
  open = b.dataset.item;
  draw();
});
$("add-idea").addEventListener("click", () => {
  if (!leave()) return;
  dirty = false;
  open = "new";
  draw();
});
$("fold").addEventListener("click", () => {
  const folded = $("work").classList.toggle("folded");
  $("fold").setAttribute("aria-expanded", !folded);
});
addEventListener("beforeunload", (e) => {
  if (dirty) e.preventDefault();
});

window.bankShow = async () => {
  if (!data.items.length) await load().catch(() => {});
  draw();
};
(async () => {
  const [t, id] = location.hash.slice(1).split("/");
  if (t === "month" || !t) return;
  try {
    await load();
    if (data.tabs.some((x) => x.key === t)) tab = t;
    if (id && item(decodeURIComponent(id))) open = decodeURIComponent(id);
    draw();
  } catch (e) {
    $("body").innerHTML = `<div class="blank"><h3>The bank could not be read</h3><p>${h(e.message)}</p></div>`;
  }
})();
