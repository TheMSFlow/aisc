#!/usr/bin/env node
/**
 * thoughts.mjs -- how an agent drafts from the founder's thoughts.
 * Playbook: agent-guides/blog/THOUGHTS_GUIDE.md
 *
 *     node scripts/control/thoughts.mjs                       what is waiting for a draft
 *     node scripts/control/thoughts.mjs draft <slug> <id> post|video --file draft.txt
 *
 * An agent only adds drafts. It never changes his words.
 */

import fs from "node:fs";
import { allThoughts, addDraft, waiting } from "./store.mjs";

const [cmd = "list", slug, id, kind, flag, file] = process.argv.slice(2);

try {
  if (cmd === "list") {
    let total = 0;
    for (const [post, data] of Object.entries(allThoughts())) {
      for (const t of data.thoughts) {
        for (const what of waiting(t)) {
          total++;
          console.log(`\n=== ${post}  [thought ${t.id}]  wants: ${what === "post" ? "a post" : "video main points"}`);
          console.log(`file: content/awakening/${post}.mdx`);
          console.log(`his words:\n${t.text}`);
          const last = t.drafts.filter((d) => d.kind === what).at(-1);
          if (last) console.log(`\nprevious draft (${last.date}):\n${last.text}`);
          if (t.as[what].again) console.log(`what was wrong: ${t.as[what].again.words || "(not said)"}`);
        }
      }
    }
    console.log(total ? `\n${total} draft${total === 1 ? "" : "s"} wanted.` : "Nothing is waiting for a draft.");
  } else if (cmd === "draft") {
    if (flag !== "--file" || !file) throw new Error("Usage: draft <slug> <id> post|video --file draft.txt");
    addDraft(slug, Number(id), kind, fs.readFileSync(file, "utf8"));
    console.log(`Added a ${kind} draft to thought ${id} on ${slug}.`);
  } else {
    throw new Error(`Unknown command ${cmd}`);
  }
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
