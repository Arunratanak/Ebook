import type { Metadata } from "next";
import ReadingDashboard from "@/app/components/readingDashboard";

export const metadata: Metadata = { title: "Your reading" };

export default function ProfilePage() {
  return <ReadingDashboard />;
}
