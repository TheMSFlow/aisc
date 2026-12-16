import ClarityCallRedirect from "@/components/clarity-call/ClarityCallRedirect";

const TITLE = "Book a 1:1 Clarity Call | AI Stakeholder Challenge";
const DESCRIPTION =
  "Twenty minutes with Michael Steve on the AI Stakeholder Challenge delivered privately, one-on-one, and scheduled around your calendar.";

// This page exists so the VVIP call is shared under our own domain (founder,
// 2026-11-02). A bare Cal.com link previews with Cal.com's card; this one
// carries the founder's artwork, GA counts every visit, and the booking URL
// lives in one place (BOOKING_URL in the component) if it ever changes.
// The artwork is the founder's LinkedIn Featured cover "Start with Clarity"
// (redesigned 2026-12-16), so the link and the Featured card look the same.
// A new file name for each new design, so share previews don't keep the old one.
const OG_IMAGE = {
  url: "/clarity-call/og-clarity-call-2026-12-16.jpg",
  width: 1200,
  height: 627,
  alt: "Start with Clarity: book your 20-minute clarity call with Michael Steve",
};

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: "/clarity-call",
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/clarity-call",
    type: "website",
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE.url],
  },
  // A hop, not a landing page.
  robots: {
    index: false,
    follow: true,
  },
};

export default function ClarityCallPage() {
  return <ClarityCallRedirect />;
}
