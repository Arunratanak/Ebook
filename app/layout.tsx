import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Folio - A Free Ebook Library", template: "%s | Folio" },
  description: "Browse and read more than 60,000 free ebooks from Project Gutenberg.",
};

export const viewport: Viewport = { themeColor: "#1a0b1b" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={geistSans.variable}>
      <body>{children}</body>
    </html>
  );
}
