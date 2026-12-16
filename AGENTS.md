<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

---

# Frontend Design — Always Do First

**Before writing any frontend or design code, every session, no exceptions:**

1. Invoke the `frontend-design` skill (`frontend-design:frontend-design`)
2. Read `agent-guides/DESIGN_GUIDE.md` and `agent-guides/AISC_BRIEF.md`
3. State your design plan — palette, type pairing, layout concept, and one signature element — before touching any component

**Screenshot comparison loop (mandatory for all design tasks):**

- Dev server runs at `http://localhost:3003` via `npm run dev` — never start a second instance
- Take screenshots with: `node screenshot.mjs` (saves to `./screenshots/` with auto-increment)
- Optional label: `node screenshot.mjs http://localhost:3003 hero`
- After each change: screenshot → read the PNG → compare against intent → fix mismatches → re-screenshot
- Do **at least 2 comparison rounds**. Stop only when no visible gaps remain or the user says so
- When comparing, be specific: "heading tracking is too loose", "card border is dark-blue/10 but should be dark-blue/15"

---

# AISC Agent System

This project is the landing page for the **AI Stakeholder Challenge (AISC)** — a premium 7-day leadership program by Michael Steve. Before working on any copy, design, or content task, read the relevant guide below.

## Guides

- **`agent-guides/AISC_BRIEF.md`** — Start here. The definitive AISC foundation: what it is, who it's for, the 7-day journey, pricing, three audience tiers, key brand reframes, and what AISC is NOT.

- **`agent-guides/COPY_GUIDE.md`** — For copywriting tasks. Brand voice, audience-specific angles and hooks, section-by-section copy direction, forbidden phrases, and CTA principles.

- **`agent-guides/DESIGN_GUIDE.md`** — For design and frontend tasks. v2 visual direction (premium/editorial), color and typography guidance, section architecture, component reuse notes from v1, and screenshot references.

### Program reference (`program/`) — what each day actually teaches

- **`program/PROGRAM_REFERENCE.md`** — The day-by-day report: theme, format, draft objectives, session content, tasks, outputs and resources for Day 0 through Day 7 and the Roadmap, plus a list of where the program's own materials disagree. Read it before editing or moving program content. AISC_BRIEF stays the source for copy; this is the source for curriculum detail.
- **`program/resources/`** — The program resources as Markdown, one folder per day. **These are the reference for program content (founder, 2026-10-08): edit them here, not the Office files in `website-context/aisc_resources/`, which are the frozen originals. The Google Docs participants receive are edited directly only once the founder has approved the exact change, and never replaced, moved or re-shared (`WORKING_RULES.md` rule 26, 2026-10-23; until then they were never touched).** Gitignored, so there is no undo: never run `scripts/program-convert.mjs --force`, which re-imports and discards edits. See `program/README.md`.
- **`scripts/program-docx.mjs`** — Builds the designed document for a resource: `node scripts/program-docx.mjs program/resources/<folder>/<slug>.md` writes a `.docx` beside it, in the look of the existing day resources. **A resource ends up as a Word file or Google Doc, so Michael reviews it as the designed document (founder, 2026-10-08)**: rebuild it whenever a resource is written or edited. Skills, agent instructions and other files that are finished as Markdown are still reviewed as Markdown. Never edit the `.docx` by hand.
- **`scripts/program-deck.mjs`** — The same for session notes, which are slides: `node scripts/program-deck.mjs program/resources/<folder>/<slug>.md` writes a `.pptx` beside the Markdown by copying the slide designs of the original Day 2 deck. Render it with `scripts/deck-preview.mjs` and look before handing it over.
- **`program/DAY_7_AI_GOVERNANCE_SCOPE.md`** — The agreed scope for giving Day 7 ("AI Governance") material of its own, with `program/DAY_7_GOVERNANCE_INVENTORY.md` showing where that material sat before. Work in progress.
- **`program/DAY_2_AI_READINESS_SCOPE.md`** — The agreed scope for replacing Day 2 ("AI Labs") with "AI Readiness". Work in progress: `PROGRAM_REFERENCE.md` still describes the program as it runs today.
- **`program/AI_READINESS_TEMPLATE.md`** — An organisation-level AI readiness assessment written out in full as a template: 7 sections, 72 questions, scored options and recommendations, how it scores, the founder's run, and insights for AISC. Internal reference only, never published as it stands. Never name the source it was studied from (founder, 2026-10-22).

### Blog guides (`agent-guides/blog/`) — for "The Awakening" at `/awakening`

- **`agent-guides/blog/BLOG_BRIEF.md`** — Start here for any blog task. What The Awakening blog is, content pillars, taxonomy (audiences, industries, types), URL map, and what the blog is NOT.
- **`agent-guides/blog/CONTENT_GUIDE.md`** — For writing articles. Frontmatter template and rules, MDX components, structure rules, blog voice deltas, publish workflow.
- **`agent-guides/blog/RESEARCH_GUIDE.md`** — For researching topics and verifying claims. Claims discipline, sourcing standards, AISC internal source material.
- **`agent-guides/blog/SEO_GUIDE.md`** — For titles, descriptions, internal linking, and metadata decisions. What the system automates vs what the writer controls.
- **`agent-guides/blog/SOCIAL_GUIDE.md`** — For LinkedIn and Instagram assets made from published briefings. Cover anatomy and the three design families, headline gradients, the background map, the infographic-fit rule, the UTM convention. Assets are built one at a time on request, never in batch.
- **`.claude/agents/cover.md`** and **`.claude/agents/infographic.md`** — the two builders. Ask them by name rather than rebuilding the reasoning. No vertical scripts are written (founder, 2026-11-29).
- **`agent-guides/blog/CONTROL_PLAN.md`** — The Awakening control (`npm run dashboard`): one focused view per post. What is built and what is next.
- **`agent-guides/blog/LINKEDIN_PLAN.md`** — The LinkedIn space of the control (`/linkedin`): the idea bank of every piece of content outside the blog, the month board to come, and the founder's decisions.
- **`agent-guides/blog/NEWS_GUIDE.md`** — When the founder says "find the news" (or /find-news), and on the daily run: 3 to 5 stories a leader must take a position on, added to the News tab of the LinkedIn bank.
- **`agent-guides/blog/NOTES_GUIDE.md`** — When the founder says "pick up my notes": his review notes on blog posts, how to act on them and answer.
- **`agent-guides/blog/THOUGHTS_GUIDE.md`** — When the founder says "draft my thoughts": drafts from what he wrote on a post, beside his words.
- **`agent-guides/blog/DISTRIBUTION_LOG.md`** — The social manifest and queue. What has been produced, what has shipped, and which briefing is next. Check it before making any social asset; update it after.
- **`agent-guides/blog/TOPIC_LEDGER.md`** — The topic and link registry. Every briefing is reserved here before drafting (primary query dedupe) and confirmed at publish. Link graph is generated by `node scripts/blog-links-report.mjs`.

## When to read which guide

| Task type | Read |
|-----------|------|
| Writing hero, headlines, or section copy | AISC_BRIEF + COPY_GUIDE |
| Redesigning or rebuilding a section | AISC_BRIEF + DESIGN_GUIDE |
| Building a new component | AISC_BRIEF + DESIGN_GUIDE |
| Refining pricing, FAQ, or curriculum | AISC_BRIEF + COPY_GUIDE + DESIGN_GUIDE |
| Any task involving AI Governance or Day 7 content | AISC_BRIEF — note this is the closing session (the capstone is the Day 3 Milestone Task) |
| Editing, restructuring, or checking what a day covers | program/PROGRAM_REFERENCE + the day's files in program/resources/ |
| Writing or editing a blog article | blog/BLOG_BRIEF + blog/CONTENT_GUIDE + blog/SEO_GUIDE + COPY_GUIDE |
| Researching a blog topic | blog/BLOG_BRIEF + blog/RESEARCH_GUIDE |
| Blog UI, routes, or components | blog/BLOG_BRIEF + DESIGN_GUIDE |
| Video covers, infographics, or social copy | blog/SOCIAL_GUIDE + blog/DISTRIBUTION_LOG + blog/BLOG_BRIEF + COPY_GUIDE + DESIGN_GUIDE |

## Source context (read-only reference)

The `website-context/` directory contains raw source material:
- `website-context/aisc_resources/` — Program resources from each day (documents, worksheets, session notes)
- `website-context/learning center/` — Learning center pages, tools, and screenshots from inside the challenge
- `website-context/v1/` — Previous version of the landing page (React/Vite). Components and content are directly reusable reference material.

Do not modify anything in `website-context/`.

## Audience priority

Lead all copy and hero-level design decisions toward the **Chief (C-suite)** audience first. Secondary: Leaders of Leaders. Tertiary: Emerging Leaders. See `COPY_GUIDE.md` for audience profiles.
