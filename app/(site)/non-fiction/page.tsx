import type { Metadata } from "next";
import KindPage from "@/app/components/kindPage";

export const metadata: Metadata = { title: "Non-Fiction" };

export default function NonFictionPage() {
  return (
    <KindPage
      title="Non-Fiction"
      kind="non-fiction"
      rows={["philosophy", "history", "biography", "essays", "science", "travel", "nature", "cooking"]}
    />
  );
}
