/* The LinkedIn month board. Shares $, h, send and toast with linkedin.js.
   Address: #month/YYYY-MM or #month/YYYY-MM/YYYY-MM-DD. */

let view = "month";
let board = null;
let ym = "";
let picked = ""; // the chosen day's date

const WD = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const dayName = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const monthName = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const shift = (m, n) => {
  const d = new Date(`${m}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};
const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

window.boardOn = () => view === "month";

async function loadBoard() {
  const res = await fetch(`/api/linkedin/board?month=${ym}`);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || res.statusText);
  board = body;
}

function setView(v) {
  view = v;
  document.querySelectorAll("#views [data-view]").forEach((b) => b.setAttribute("aria-selected", b.dataset.view === v));
  const month = v === "month";
  for (const id of ["tabs", "filters", "search", "items"]) $(id).hidden = month;
  $("add-idea").hidden = month || tab !== "ideas";
  $("day").hidden = !month;
  $("work").classList.toggle("on-board", month);
  $("mast-title").textContent = month ? "Month board" : "Idea bank";
}

/* ---- the calendar ---- */

function drawBoard() {
  const c = board.count;
  $("count").textContent = `${c.ready} of ${c.days} days ready. ${c.open} open.`;
  $("head").innerHTML = `<div class="head-top month-nav">
      <button type="button" class="nav-step" data-step="-1" aria-label="Previous month">‹</button>
      <h2>${h(monthName(ym))}</h2>
      <button type="button" class="nav-step" data-step="1" aria-label="Next month">›</button>
      ${ym !== thisMonth() ? `<button type="button" class="nav-now" data-step="0">This month</button>` : ""}
    </div>
    <p class="where">One post a weekday. Wednesdays take the next blog post not yet on LinkedIn${
      board.waiting ? `; ${board.waiting} more ${board.waiting === 1 ? "is" : "are"} waiting in the queue` : ""
    }. The other days are open until you fill them.</p>`;

  const lead = (week) => (week[0].wd > 1 ? Array(week[0].wd - 1).fill(`<div class="cell none" aria-hidden="true"></div>`).join("") : "");
  $("body").innerHTML = `<div class="board" role="grid" aria-label="${h(monthName(ym))}">
    <div class="board-row board-heads" role="row">${[1, 2, 3, 4, 5]
      .map((n) => `<div class="col-head" role="columnheader"><b>${WD[n]}</b><span>${h(board.types[n].name)}</span></div>`)
      .join("")}</div>
    ${board.weeks
      .map(
        (week) => `<div class="board-row" role="row">${lead(week)}${week
          .map((d) => {
            const s = d.slot;
            const at = s ? board.stages.indexOf(s.stage) : 0;
            const cls = ["cell", s ? `filled kind-${s.kind}` : "open", d.past ? "past" : "", d.today ? "today" : "", d.date === picked ? "picked" : "", s?.missing ? "missing" : ""]
              .filter(Boolean)
              .join(" ");
            return `<button type="button" role="gridcell" class="${cls}" data-date="${d.date}" aria-label="${h(dayName(d.date))}: ${s ? `${h(s.title)}, ${h(s.stage)}` : "open"}">
              <span class="c-date">${Number(d.date.slice(8))}</span>
              ${s
                ? `<span class="c-title">${h(s.title)}</span><span class="c-stage">${h(s.stage)}</span>`
                : `<span class="c-open">Open</span>`}
              <span class="c-bar" aria-hidden="true"><i style="width:${s ? Math.round((at / (board.stages.length - 1)) * 100) : 0}%"></i></span>
            </button>`;
          })
          .join("")}</div>`,
      )
      .join("")}
  </div>`;
  drawDay();
  location.replace(`#month/${ym}${picked ? `/${picked}` : ""}`);
}

/* ---- the chosen day, in the left panel ---- */

function drawDay() {
  const d = board.weeks.flat().find((x) => x.date === picked);
  if (!d) {
    $("day").innerHTML = `<p class="day-hint">Choose a day on the board to fill it or move it along.</p>
      <ul class="legend">${board.stages.map((s, i) => `<li><span class="c-bar"><i style="width:${Math.round((i / (board.stages.length - 1)) * 100)}%"></i></span>${h(s)}</li>`).join("")}</ul>`;
    return;
  }
  const s = d.slot;
  const head = `<h3>${h(dayName(d.date))}</h3><p class="day-type">${h(d.type.name)}. ${h(d.type.hint)}.</p>`;
  if (!s) return drawChoose(d, head);
  $("day").innerHTML = `${head}
    <div class="day-what">
      <p class="day-title">${h(s.title)}</p>
      <p class="day-from">${h(s.from)}${s.auto ? ". Placed from the queue" : ""}</p>
      ${s.missing ? `<p class="day-warn">This piece is no longer where it was. Choose another.</p>` : ""}
      ${s.kind === "bank" && !s.missing ? `<a class="day-link" href="#" data-open="${h(s.ref)}">Open it in the bank</a>` : ""}
    </div>
    <p class="day-label">Stage</p>
    <div class="stages" role="radiogroup" aria-label="Stage">${board.stages
      .filter((x) => x !== "Open")
      .map((x) => `<button type="button" role="radio" data-stage="${h(x)}" aria-checked="${x === s.stage}">${h(x)}</button>`)
      .join("")}</div>
    <label class="day-label">Link to the post<input id="d-link" type="url" placeholder="Once it is posted" value="${h(s.link || "")}"></label>
    <label class="day-label">Note<textarea id="d-note" rows="3">${h(s.note || "")}</textarea></label>
    <div class="day-bar">
      <button type="button" class="btn-save" id="d-save">Save the day</button>
      <button type="button" class="btn-delete" id="d-change">Change what goes here</button>
    </div>
    <button type="button" class="btn-delete day-clear" id="d-clear">Clear this day</button>`;

  let stage = s.stage;
  $("day").querySelectorAll("[data-stage]").forEach((b) =>
    b.addEventListener("click", () => {
      stage = b.dataset.stage;
      $("day").querySelectorAll("[data-stage]").forEach((x) => x.setAttribute("aria-checked", x === b));
    }),
  );
  $("d-save").addEventListener("click", () =>
    put({ date: d.date, action: "set", kind: s.kind, ref: s.ref, title: s.title, stage, link: $("d-link").value.trim(), note: $("d-note").value }, "Saved"),
  );
  $("d-change").addEventListener("click", () => drawChoose(d, head, s));
  $("d-clear").addEventListener("click", () => {
    if (confirm(`Clear ${dayName(d.date)}?\n\nThe day goes back to open. Nothing is deleted from the bank or the blog.`))
      put({ date: d.date, action: "clear" }, "Cleared");
  });
  $("day").querySelector("[data-open]")?.addEventListener("click", (e) => {
    e.preventDefault();
    openInBank(s.ref);
  });
}

function drawChoose(d, head, before) {
  const waiting = board.blog.filter((b) => !b.linkedin && !board.placed.includes(b.slug));
  const groups = {};
  for (const p of board.bank) (groups[p.tab] ||= []).push(p);
  const names = { ideas: "My ideas", news: "News", posts: "Posts", formats: "Carousels, polls", videos: "Videos", skool: "Skool" };
  $("day").innerHTML = `${head}
    <label class="day-label">From the idea bank
      <select id="c-bank"><option value="">Choose a piece</option>${Object.entries(groups)
        .map(([t, list]) => `<optgroup label="${h(names[t] || t)}">${list
          .map((p) => `<option value="${h(p.id)}">${h(p.title)}${p.part ? ` (${h(p.part)})` : ""}</option>`)
          .join("")}</optgroup>`)
        .join("")}</select>
    </label>
    <label class="day-label">Or a blog post not yet on LinkedIn
      <select id="c-blog"><option value="">Choose a post</option>${waiting
        .map((b) => `<option value="${h(b.slug)}">${b.row ? `${b.row}. ` : ""}${h(b.title)}</option>`)
        .join("")}</select>
    </label>
    <div class="day-bar">
      <button type="button" class="btn-save" id="c-put">Put it on this day</button>
      ${before ? `<button type="button" class="btn-delete" id="c-back">Keep what is there</button>` : ""}
    </div>`;
  $("c-bank").addEventListener("change", () => $("c-bank").value && ($("c-blog").value = ""));
  $("c-blog").addEventListener("change", () => $("c-blog").value && ($("c-bank").value = ""));
  $("c-put").addEventListener("click", () => {
    const ref = $("c-bank").value || $("c-blog").value;
    if (!ref) return toast("Choose a piece or a blog post first");
    const kind = $("c-bank").value ? "bank" : "blog";
    const title = kind === "bank" ? board.bank.find((p) => p.id === ref)?.title : board.blog.find((b) => b.slug === ref)?.title;
    put({ date: d.date, action: "set", kind, ref, title }, "Placed");
  });
  $("c-back")?.addEventListener("click", drawDay);
}

async function put(body, said) {
  try {
    await send("/api/linkedin/slot", body);
    await loadBoard();
    drawBoard();
    toast(said);
  } catch (e) {
    toast(e.message);
  }
}

async function openInBank(id) {
  setView("bank");
  await window.bankShow();
  const it = data.items.find((i) => i.id === id);
  if (it) {
    tab = it.tab;
    open = id;
    draw();
  }
}

async function showMonth(m) {
  ym = m;
  try {
    await loadBoard();
    if (picked && !picked.startsWith(ym)) picked = "";
    drawBoard();
  } catch (e) {
    $("body").innerHTML = `<div class="blank"><h3>The board could not be read</h3><p>${h(e.message)}</p></div>`;
  }
}

/* ---- events ---- */

$("views").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-view]");
  if (!b || b.dataset.view === view || !leave()) return;
  dirty = false;
  setView(b.dataset.view);
  if (view === "month") showMonth(ym || thisMonth());
  else window.bankShow();
});
$("head").addEventListener("click", (e) => {
  const b = e.target.closest("[data-step]");
  if (!b || view !== "month") return;
  const n = Number(b.dataset.step);
  picked = "";
  showMonth(n ? shift(ym, n) : thisMonth());
});
$("body").addEventListener("click", (e) => {
  const c = e.target.closest(".cell[data-date]");
  if (!c || view !== "month") return;
  picked = c.dataset.date;
  document.querySelectorAll(".cell.picked").forEach((x) => x.classList.remove("picked"));
  c.classList.add("picked");
  drawDay();
  location.replace(`#month/${ym}/${picked}`);
});

(() => {
  const [v, m, d] = location.hash.slice(1).split("/");
  if (v && v !== "month") {
    setView("bank");
    return;
  }
  setView("month");
  picked = /^\d{4}-\d{2}-\d{2}$/.test(d || "") ? d : "";
  showMonth(/^\d{4}-\d{2}$/.test(m || "") ? m : thisMonth());
})();
