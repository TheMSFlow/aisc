import { Newsreader } from "next/font/google";
import OfficeSprintHeader from "@/components/office-sprint/OfficeSprintHeader";
import OfficeSprintWeek from "@/components/office-sprint/OfficeSprintWeek";
import SprintMotion from "@/components/office-sprint/SprintMotion";
import OfficeSprintReport from "@/components/office-sprint/OfficeSprintReport";
import {
  OfficeSprintHero,
  OfficeSprintPains,
  OfficeSprintDays,
  OfficeSprintBehind,
  OfficeSprintFit,
  OfficeSprintOutside,
  OfficeSprintFAQ,
} from "@/components/office-sprint/OfficeSprintSections";

// The report's title face, on this page only (founder, 2026-11-27: the page
// and its sample report rebuilt in the report's executive style).
const newsreader = Newsreader({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-newsreader",
  display: "swap",
});

const TITLE = "AI Office Sprint | Michael Steve";
const DESCRIPTION =
  "For organizations that know AI matters, but not what to do next. Three live sprints of 45 minutes for 5 to 20 key people, Monday to Wednesday, then a report for your leadership on Thursday: where AI fits, what stands in the way, how your people respond and the AI policy they would keep.";

// The founder's LinkedIn Featured cover "AI Office Sprint" (redesigned
// 2026-12-16), so the link and the Featured card look the same. It replaced the
// generated card in ./opengraph-image.jsx, which would override this if it came
// back. A new file name for each new design, so share previews don't keep the old one.
const OG_IMAGE = {
  url: "/office-sprint/og-ai-office-sprint-2026-12-16.jpg",
  width: 1200,
  height: 627,
  alt: "AI Office Sprint: know your next step with AI in three days",
};

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: "/office-sprint",
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/office-sprint",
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

export default function OfficeSprintPage() {
  return (
    <div className={`${newsreader.variable} os-page`}>
      <SprintMotion />
      <OfficeSprintHeader />
      <main>
        <OfficeSprintHero />
        <OfficeSprintPains />
        <OfficeSprintDays />
        <OfficeSprintWeek />
        <OfficeSprintReport />
        <OfficeSprintBehind />
        <OfficeSprintFit />
        <OfficeSprintOutside />
        <OfficeSprintFAQ />
      </main>
      {/* No footer, as on /coaching: the page exists to take applications. */}
    </div>
  );
}
