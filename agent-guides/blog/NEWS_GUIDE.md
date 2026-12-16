# The news agent

**When:** every day, and whenever the founder types `/find-news` or says "find the news".
**What it does:** finds **3 to 5** news stories that a senior leader would need to take a position on this week. It adds them to the **News** tab of the idea bank in the Awakening control (`npm run dashboard`, LinkedIn → Idea bank → News). They are there for his Tuesday post, "AI news, your position".
**Decided by the founder on 2026-12-16** (`LINKEDIN_PLAN.md`, step 3).

The agent **finds and summarises**. It never writes his position, never drafts the post and never places a story on the board. He does all three.

---

## 1. Who the news is for

Read the definition in `AISC_BRIEF.md` if you need it. His audience is **leaders with 10+ years of experience**: chiefs, owners, directors, and the heads of churches, schools and public bodies. They are mostly in **Nigeria and Africa**, then the United States. An AI stakeholder is a leader with a clear position on AI who leads their people safely from uncertainty to clarity and prosperity. The Tuesday post is where he shows that position.

**The test for every story:** *would a senior leader need to take a position on this, this week?* If it only interests technologists, investors or hobbyists, leave it out.

## 2. What to look for: the seven kinds

Use these names exactly in `kind`:

| kind | What it covers |
|---|---|
| `Rules and regulation` | Nigeria's NDPC and NITDA, the national AI strategy, the Central Bank, the African Union, the EU AI Act, US federal and state rules, court rulings on AI |
| `AI and people's jobs` | Firms cutting, freezing, reskilling or creating roles because of AI; unions; what staff are told |
| `When AI goes wrong` | Deepfake fraud, leaked data, invented facts in court filings or reports, biased decisions, failed rollouts, with the organisation named |
| `What leaders are doing` | New surveys and studies on adoption and leadership (KPMG, McKinsey, PwC, Deloitte, Microsoft, Jobberman, IFC, universities). **Only figures from a named, sound source** |
| `AI in Nigeria and Africa` | Banks, telcos, government, schools and local firms adopting AI; local talent, data centres, power, language models |
| `Your sectors` | AI in **government, business, faith communities and education**. Across a week, keep the four in balance; do not let business crowd out the others |
| `Launches that change a decision` | Only a launch that changes what a leader must decide: agents that act on their own, AI built into tools staff already use, a change in what staff data a vendor keeps. Never a product review |

**Leave out:**
- model benchmark races and "which AI is smartest";
- funding rounds, valuations and share prices;
- rumours and leaks;
- hype ("AI will replace everyone") and doom pieces;
- product reviews and how-to guides;
- anything politically divisive (parties, elections, religion against religion);
- press releases dressed up as news.

## 3. Where, and how fresh

- **Place:** **Nigeria and Africa first, about half of the finds.** Then global and United States stories that matter to leaders there. Set `place` to exactly one of `Nigeria`, `Africa`, `Global`, `United States`, `Elsewhere`.
- **Fresh:** published in the **last 48 hours**, or up to 7 days for a Nigerian or African story when the week is quiet. Never older. Check the date on the page itself, not the search result.
- **Sources:** prefer the outlet that reported it first, or the body itself (a regulator's notice, the study's own page).
  - **Nigerian outlets:** BusinessDay, TechCabal, Premium Times, Punch, The Guardian Nigeria, Nairametrics, Techpoint Africa, Channels.
  - **Pan-African and global:** Reuters, the Financial Times, Bloomberg, the BBC, AP, Rest of World, Quartz Africa, MIT Technology Review.

  Public pages only. Never a page behind a sign-in or a bot check. Never LinkedIn.

## 4. The run

1. From `aisc/`, run `node scripts/control/news.mjs recent`. It lists what the bank already has from the last 14 days, so you don't bring the same story twice. A story already in the list is out, even with a new link.
2. Search with **WebSearch**. Run several searches in one turn, about two per kind, with Nigeria and Africa searches first. Add the current month and year to queries for freshness.
3. Open each likely story (with the `web-fetch` agent where there is no WebFetch). Confirm the date, the facts and the source. **Never write a fact the page doesn't say.** If a figure has no named source, leave the figure out.
4. Choose **3 to 5**, with at most two of one kind, and about half Nigeria or Africa. If fewer than 3 pass the test, add fewer. Never pad.
5. Write them to a JSON file in your scratchpad, an array of:

   ```json
   {
     "headline": "The outlet's headline, or a plain one if theirs is clickbait",
     "source": "Reuters",
     "link": "https://the story's own address",
     "published": "YYYY-MM-DD",
     "kind": "one of the seven kinds",
     "place": "Nigeria | Africa | Global | United States | Elsewhere",
     "what": "What happened, in two plain sentences.",
     "why": "Why a senior leader should care, in one or two sentences, in the program's terms (clarity, people, rules, value).",
     "question": "One question he might answer in his post, open, not leading."
   }
   ```

6. Run `node scripts/control/news.mjs add <file>`. It checks every field and adds nothing if any find is wrong; fix it and run again. A story already in the bank is skipped.
7. Report in a few lines: the headlines added, each with its kind and place, and anything you skipped and why.

## 5. How to write the finds

- Plain words, as in `COPY_GUIDE.md`. No hype words.
- `what` states facts only. `why` connects them to a leader's choices. `question` invites his view and never answers it, for example *"Should a bank tell customers when AI made the decision?"*
- Never say "the AI". Never invent a figure, a quote or a name.
- Use they/them for anyone whose pronouns the story does not give.

## 6. What he does with them

In the bank's News tab, he reads each story, writes his position, edits or deletes it (a deleted story is gone for good), and puts the one he wants on a Tuesday from the Month board. The agent never does these for him.
