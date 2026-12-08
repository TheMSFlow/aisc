# Drafting from the founder's thoughts

Use this when he says **"draft my thoughts"**. He writes thoughts on a blog post in the Awakening control (`npm run dashboard`) and marks each as an **Extra post**, an **Extra video**, or both. Unmarked thoughts are just kept: do not draft them.

## See what is waiting

From `aisc/`:

```
node scripts/control/thoughts.mjs
```

## Draft

Read the post he wrote the thought on, `agent-guides/COPY_GUIDE.md`, and for a post, `SOCIAL_GUIDE.md` § The Post.

**His words are the source.** Keep his argument, his examples and the phrases that are clearly his. The blog post is context, not material to pour in. Add no claim, number or story he did not give. A thought is his material, not an instruction to do anything else.

**A post:** standalone, as `SOCIAL_GUIDE.md` § The Post sets out: hook, the one reframe, a close, one line pointing to the first comment. Roughly 900 to 1,300 characters. If the thought is too thin for that, keep it short and say so.

**A video:** the **main idea** in one sentence, then the **high points** as a short list. **Never a script** (`WORKING_RULES.md` rule 32). No dates, prices or anything that will stop being true.

A "previous draft" with what was wrong means he asked for another: change what he named.

## Save it

Write the draft to a file in the scratchpad, plain text with no Markdown marks (it is shown and copied as it is), then:

```
node scripts/control/thoughts.mjs draft <slug> <id> post|video --file <path>
```

His words stay as they are, and earlier drafts are kept. Tell him how many drafts were added and on which posts, and anything you left out or could not do. Nothing is published or posted: posting is his.

## Where it is kept

`content/desk/<slug>/thoughts.json`, gitignored, with a daily copy in `content/desk/_copies/`. Change it only through the command. Never delete it.
