import type { Metadata } from "next";
import KindPage from "@/app/components/kindPage";

export const metadata: Metadata = { title: "Fiction" };

export default function FictionPage() {
  return (
    <KindPage
      title="Fiction"
      kind="fiction"
      rows={[
        "classics",
        "romance",
        "mystery",
        "science-fiction-fantasy",
        "horror",
        "adventure",
        "historical-novels",
        "short-stories",
        "children",
        "humour",
        "plays",
        "poetry",
      ]}
    />
  );
}
