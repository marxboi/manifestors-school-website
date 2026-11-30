import type { Metadata } from "next";
// @ts-ignore Next.js processes global CSS imports.
import "./globals.css";
import { school } from "@/data/school";
export const metadata: Metadata = {
  title: `${school.name} | ${school.motto}`,
  description:
    "Manifestors School, Agbede, Ikorodu, Lagos State. Quality and affordable education with life skills for tomorrow’s responsible leaders.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-NG">
      <body>{children}</body>
    </html>
  );
}
