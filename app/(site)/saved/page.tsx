import type { Metadata } from "next";
import MyListDashboard from "@/app/components/myListDashboard";

export const metadata: Metadata = { title: "My List" };

export default function SavedPage() {
  return <MyListDashboard />;
}
