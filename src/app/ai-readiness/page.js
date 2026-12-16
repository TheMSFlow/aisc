import Link from "next/link";
import ReadinessCheck from "@/components/readiness/ReadinessCheck";
import { INTELLIGENCE_API_BASE } from "@/lib/sites";

// The free AI readiness check. A public version of the Learning Center's Day 2
// Readiness Scorecard: first name and email first, the 24 statements, six
// scores and no total, and the report emailed by intelligence as soon as the
// last statement is rated. This site stores
// and sends nothing itself. Scope: aisc/program/AI_READINESS_PUBLIC_SCOPE.md.

const TITLE = "Free AI Readiness Check | AI Stakeholder Challenge";
const DESCRIPTION =
  "Twenty-four plain statements about your own work. Six scores side by side, no total, and your report by email. See where you stand on AI in about ten minutes.";

// The founder's LinkedIn Featured cover "AI Readiness Check" (2026-12-16), so the
// link and the Featured card look the same. Before it, this page shared the
// homepage card. A new file name for each new design, so share previews don't
// keep the old one.
const OG_IMAGE = {
  url: "/ai-readiness/og-ai-readiness-2026-12-16.jpg",
  width: 1200,
  height: 627,
  alt: "AI Readiness Check: see how ready you are for AI across six key dimensions",
};

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/ai-readiness" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/ai-readiness",
    type: "website",
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE.url],
  },
};

// The statements live in intelligence, so the wording has one home. Read on
// the server and refreshed hourly; if this read fails, the check asks again
// from the browser.
async function getScorecard() {
  const base = INTELLIGENCE_API_BASE;
  if (!base) return null;
  try {
    const res = await fetch(`${base}/api/public/aisc/readiness/scorecard`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data?.dimensions) ? data : null;
  } catch {
    return null;
  }
}

export default async function AiReadinessPage() {
  const scorecard = await getScorecard();
  return (
    <main className="flex min-h-screen flex-col bg-offwhite">
      <div className="px-5 py-5 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="font-ptsans text-lg tracking-wide text-dark-blue sm:text-xl"
        >
          AI STAKEHOLDER <span className="font-bold">CHALLENGE</span>
        </Link>
      </div>
      {/* No sales sections, no The Awakening, no site footer and no briefings
          on the readiness pages (founder, 2026-10-25 and 2026-11-19). */}
      <ReadinessCheck
        initialScorecard={scorecard}
      />
    </main>
  );
}
