/**
 * board.mjs -- the LinkedIn month board: one post a weekday, each weekday with
 * its type (founder's order, 2026-12-16), each slot with its stage.
 * Kept in content/desk/linkedin/board.json (gitignored), copied daily, as the
 * rest of the desk.
 *
 * Only what is certain fills itself: from this week on, each Wednesday takes the
 * next blog post in queue order that is not yet on LinkedIn, once, and keeps it.
 * Every other day is open until he fills it.
 */

import fs from "node:fs";
import path from "node:path";
import { DESK } from "./store.mjs";

const FILE = path.join(DESK, "linkedin", "board.json");

export const TYPES = {
  1: { name: "Personal story", hint: "Your journey, and the people around you" },
  2: { name: "AI news, your position", hint: "Kept open, filled in the week" },
  3: { name: "Teaching, from the blog", hint: "The next blog post in the queue" },
  4: { name: "Show the work", hint: "The week's one direct invitation" },
  5: { name: "Your take on what did well", hint: "A topic that has done well, credited" },
};

export const STAGES = ["Open", "Idea chosen", "Drafted", "Approved", "Image ready", "Scheduled", "Posted"];
const READY = STAGES.indexOf("Approved");

const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const load = () => (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : { slots: {} });

function save(data) {
  const copy = path.join(DESK, "_copies", today(), "linkedin.board.json");
  if (fs.existsSync(FILE) && !fs.existsSync(copy)) {
    fs.mkdirSync(path.dirname(copy), { recursive: true });
    fs.copyFileSync(FILE, copy);
  }
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(`${FILE}.tmp`, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(`${FILE}.tmp`, FILE);
}

/** The weekdays of a month ("YYYY-MM"), Monday to Friday, in weeks. */
function weekdays(ym) {
  const [y, m] = ym.split("-").map(Number);
  const out = [];
  for (let d = new Date(Date.UTC(y, m - 1, 1)); d.getUTCMonth() === m - 1; d.setUTCDate(d.getUTCDate() + 1)) {
    const wd = d.getUTCDay();
    if (wd >= 1 && wd <= 5) out.push({ date: iso(d), wd });
  }
  return out;
}

/**
 * The month as the page draws it.
 * blog: queue rows [{ slug, title, row, linkedin: "" | "YYYY-MM-DD", link }] in queue order.
 * bank: [{ id, title, tab, project, part }] to name what a slot holds.
 */
export function month(ym, { blog, bank }) {
  if (!/^\d{4}-\d{2}$/.test(ym)) throw new Error("Month must be YYYY-MM");
  const data = load();
  const now = today();
  const days = weekdays(ym);

  // Wednesdays from this week on take the next blog post not yet on LinkedIn, once.
  const used = new Set(Object.values(data.slots).filter((s) => s.kind === "blog").map((s) => s.ref));
  const waiting = blog.filter((b) => b.row && !b.linkedin && !used.has(b.slug));
  const monday = (() => {
    const d = new Date(`${now}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return iso(d);
  })();
  let filled = false;
  for (const day of days) {
    if (day.wd !== 3 || day.date < monday || data.slots[day.date]) continue;
    const next = waiting.shift();
    if (!next) break;
    data.slots[day.date] = { kind: "blog", ref: next.slug, stage: "Idea chosen", auto: true, set: now };
    filled = true;
  }
  if (filled) save(data);

  const blogBy = Object.fromEntries(blog.map((b) => [b.slug, b]));
  const bankBy = Object.fromEntries(bank.map((b) => [b.id, b]));
  const describe = (slot) => {
    if (!slot) return null;
    if (slot.kind === "blog") {
      const b = blogBy[slot.ref];
      // What the queue records about LinkedIn wins: a posted blog post is posted.
      const posted = b?.linkedin;
      return {
        ...slot,
        title: b ? b.title : slot.title || "A blog post no longer in the queue",
        from: b?.row ? `Blog, queue ${b.row}` : "Blog",
        stage: posted ? "Posted" : slot.stage,
        link: posted ? b.link || slot.link || "" : slot.link || "",
        missing: !b,
      };
    }
    if (slot.kind === "bank") {
      const p = bankBy[slot.ref];
      return {
        ...slot,
        title: p ? p.title : slot.title,
        from: p ? `${p.project}${p.part ? ` · ${p.part}` : ""}` : "No longer in the bank",
        missing: !p,
      };
    }
    return { ...slot, title: slot.title || "", from: "" };
  };

  const weeks = [];
  for (const day of days) {
    if (day.wd === 1 || !weeks.length) weeks.push([]);
    weeks[weeks.length - 1].push({
      date: day.date,
      wd: day.wd,
      type: TYPES[day.wd],
      past: day.date < now,
      today: day.date === now,
      slot: describe(data.slots[day.date]),
    });
  }

  const all = weeks.flat();
  const ready = all.filter((d) => d.slot && STAGES.indexOf(d.slot.stage) >= READY).length;
  return {
    month: ym,
    weeks,
    stages: STAGES,
    types: TYPES,
    count: { days: all.length, ready, open: all.filter((d) => !d.slot).length },
    waiting: waiting.length,
    placed: Object.values(data.slots).filter((s) => s.kind === "blog").map((s) => s.ref),
  };
}

/** Set or clear one day. */
export function changeSlot({ date, action, kind, ref, title, stage, link, note }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) throw new Error("Not a date");
  const wd = new Date(`${date}T00:00:00Z`).getUTCDay();
  if (wd < 1 || wd > 5) throw new Error("The board runs Monday to Friday");
  const data = load();
  if (action === "clear") {
    delete data.slots[date];
  } else if (action === "set") {
    if (!["blog", "bank"].includes(kind)) throw new Error("Choose what goes on this day");
    if (!ref) throw new Error("Choose what goes on this day");
    if (stage && !STAGES.includes(stage)) throw new Error("Unknown stage");
    if (link && !/^https?:\/\/\S+$/.test(link)) throw new Error("The link must start with http");
    const before = data.slots[date] || {};
    const same = before.kind === kind && before.ref === ref;
    data.slots[date] = {
      kind,
      ref,
      title: String(title || before.title || ""),
      stage: stage || (same ? before.stage : "Idea chosen"),
      link: link ?? (same ? before.link || "" : ""),
      note: note ?? (same ? before.note || "" : ""),
      set: today(),
    };
  } else throw new Error("Unknown action");
  save(data);
  return {};
}
