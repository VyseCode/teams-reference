import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Teamspace — workspace collaboration",
  description: "Teamspace is a fictional reference clone inspired by modern team collaboration apps. Not affiliated with any real product.",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
