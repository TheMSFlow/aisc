# The Awakening control: one focused view per blog post

Written 2026-11-29 from the founder's request and answers that day. **All five steps are built (2026-11-29).** The keyword agent below is not.

## What he asked for

"For every Blog post the idea is simple":

1. "Allow me to review each blog post, published or not and drop notes. So that the agent can pick it up."
2. "Display the assets and track what is created."
3. "Allow me to write my thoughts. This can be used as an extra post or shot as a video."
4. "I'll create at least 1 long form video, 1 short video."

"I need an immersive focused view for each blog post so I can see everything happening for it at once." The control can borrow concepts from Blue Ocean.

## What he decided

| | |
|---|---|
| **Notes** | On a highlighted passage, or on the whole post |
| **Thoughts** | Kept as written. When he asks, the agent drafts a post, or the main points of a video, from them, shown beside his own words |
| **Videos** | Every post, published and new, owes 1 long and 1 short video, worked through in order |
| **Screen** | One screen, as in Blue Ocean. Pipeline and coverage move to a side panel |

## Changed after he saw step 1 (2026-11-29)

- "I don't need a script, I only need the main idea and high points." Scripts left the progress line and the tabs. The main idea is the post's description and the high points are its section headings. Script files already built stay under Info, in Files.
- "The tabs need to earn their place." Cover and infographic are one tab; details, videos, sharing and files are one tab.
- The list is minimized and expanded by an icon at its top right.
- "Yes, stop scripts." No script is written for any post. The script guide, builder agent and Word tool are retired.

## The screen

```
+--------------+-----------------------------------------------------------------+
| NEXT UP      |  Title · published 31 Jul · AI Governance · view live           |
|  post        |  Reviewed · Cover · Script · Infographic · Deck · Long · Short  |
|  post        +--------------------------------+--------------------------------+
|              |                                | [Points][Visuals][Deck][Info]  |
| ALL POSTS    |   The post itself, set for     |                                |
|  search      |   reading. Highlight a line    |  what the open tab holds       |
|  post        |   to put a note on it.         |                                |
|  post        |                                |                                |
| Pipeline     |                                |                                |
| Coverage     |                                |                                |
+--------------+--------------------------------+--------------------------------+
```

The list can be folded away, leaving only the post and its work.

**Next up** lists posts with something waiting on him (a note the agent has answered, a draft to read), then the queue in order, each showing the next thing it owes.

**All posts** is in queue number order, 1 upwards, with the number before each title; drafts without a number come last (2026-12-07). Not by date: the 26 November batch shared one date and scrambled the list. Not by completion either, at his word: "it will keep rearranging the pattern". He works from number 1 to the current post, finishing each one's assets and videos, until he has caught up.

## Each part

### Review notes

- Works on drafts and published posts.
- A note is **open**, then **answered** (the agent says what it changed, or why not), then **closed** by him.
- A note on a passage keeps the quoted words. If the passage later changes, the note says so and is not lost.
- He says **"pick up my notes"** and the agent reads every open note, edits the post and answers each one. On a published post it sets the `updated` date. It never commits or pushes, so a change goes live only when he pushes.

### Assets

- Four tabs: **Main points** (main idea and high points), **Visuals** (cover and infographic), **Deck**, **Info** (details, videos, where it was shared, files). Notes and thoughts get their place when built.
- What is shown as created is checked against the files on disk, and a mismatch with `DISTRIBUTION_LOG.md` is flagged.
- The cover headline gate stays: the headline is approved as text before anything is built from it.
- Posting to LinkedIn, Instagram and YouTube is recorded here, written to `DISTRIBUTION_LOG.md` as now.

### Videos

Two for every post, each with its own line. The long one is 10 minutes or more and the short one under 3 minutes (founder, 2026-11-29):

| | Made from | Stages |
|---|---|---|
| **Long** | The session notes deck | deck ready, recorded, edited, posted (date and link) |
| **Short** | The main idea and high points | recorded, edited, posted (date and link) |

A video made from his thoughts is an extra, counted apart from these two.

With 35 published posts, that is 70 videos owed today. 19 posts have no assets yet.

### Thoughts

- A writing space on each post, saved as he types, never reworded.
- He marks a thought as a possible **post** or **video**.
- He says **"draft my thoughts"** and the agent writes a draft beside the original. The original is never replaced.
- Each extra post or video is tracked to posted, like the others.

## Where it is kept

- Notes, thoughts, drafts and video stages: `content/desk/<slug>/`. **Added to `.gitignore`**, because this repo is pushed and these are private.
- A copy is saved daily, as Blue Ocean does. Nothing is deleted.
- The control stays on this machine: `npm run dashboard`, `http://localhost:3010`.
- The new screen goes in its own files rather than growing `scripts/dashboard.mjs`.

## Build steps

Each is shown to him and approved before the next.

1. **The focused view:** the list, the post, its assets and its progress strip. *Built: `scripts/control/`, at `/`; the earlier pages are at `/old`. It only reads: posting is still recorded on the old distribution page.*
2. **Review notes,** and the playbook for "pick up my notes". *Built: a Notes tab, highlighting, "Mark as reviewed" on the progress line, `NOTES_GUIDE.md` and `scripts/control/notes.mjs`.*
3. **Videos:** long and short on every post. *Built: recorded, edited and posting links under Info (no lengths are recorded: "I won't be tracking the minutes"); stored in `content/desk/<slug>/videos.json`.*
4. **Thoughts,** extra posts and the playbook for "draft my thoughts". *Built: a Thoughts tab saved as he types, Extra post and Extra video marks, drafts beside his words, tracking to posted; `THOUGHTS_GUIDE.md` and `scripts/control/thoughts.mjs`.*
5. **The rest:** pipeline and coverage in the side panel, old pages removed, a walk test and screenshots. *Built: overview, pipeline and coverage in a panel from the list; shares are recorded on each post under Info; the old pages are kept in `_deprecated/aisc-dashboard-pages/`; `scripts/control/tests/walk.mjs`.*

## The pause this ended

Long-form video was paused for lack of equipment, and session notes were not built for new posts. A long video for every post ends that. `SOCIAL_GUIDE.md` and `DISTRIBUTION_LOG.md` rule 8 say so (updated 2026-11-29).

## Later, not part of this build

**A keyword agent:** finds the best search terms to rank for that relate to the business, and writes a plan for ranking for them. Its findings would feed the target query of each row in `TOPIC_LEDGER.md` and the rules in `SEO_GUIDE.md`, and each post's focused view could then show the term it is meant to rank for.
