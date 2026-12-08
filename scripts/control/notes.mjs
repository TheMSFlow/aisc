#!/usr/bin/env node
/**
 * notes.mjs -- how an agent picks up the founder's review notes.
 * Playbook: agent-guides/blog/NOTES_GUIDE.md
 *
 *     node scripts/control/notes.mjs                       every open note
 *     node scripts/control/notes.mjs answer <slug> <id> "what was done"
 *     node scripts/control/notes.mjs answer <slug> <id> --file reply.txt
 *
 * An agent only answers. Closing a note is the founder's, in the control.
 */

import fs from "node:fs";
import { all, change } from "./store.mjs";

const [cmd = "list", slug, id, ...rest] = process.argv.slice(2);

try {
  if (cmd === "list") {
    let total = 0;
    for (const [post, data] of Object.entries(all())) {
      const open = data.notes.filter((n) => n.state === "open");
      if (!open.length) continue;
      console.log(`\n=== ${post}\nfile: content/awakening/${post}.mdx`);
      for (const n of open) {
        total++;
        console.log(`\n[note ${n.id}] ${n.created}${n.section ? ` · under "${n.section}"` : ""}`);
        console.log(n.quote ? `passage: ${JSON.stringify(n.quote)}` : "on the whole post");
        console.log(`founder: ${n.text}`);
        for (const r of n.replies) console.log(`  then ${r.by} (${r.date}): ${r.text}`);
      }
    }
    console.log(total ? `\n${total} open note${total === 1 ? "" : "s"}.` : "No open notes.");
  } else if (cmd === "answer") {
    const reply = rest[0] === "--file" ? fs.readFileSync(rest[1], "utf8") : rest.join(" ");
    change(slug, { action: "answer", id: Number(id), reply });
    console.log(`Answered note ${id} on ${slug}.`);
  } else {
    throw new Error(`Unknown command ${cmd}`);
  }
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
