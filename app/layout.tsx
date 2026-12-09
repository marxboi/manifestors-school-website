import type { Metadata } from "next";
import { connection } from "next/server";
import "./globals.css";
import { school } from "@/data/school";
export const metadata: Metadata = {
  title: `${school.name} | ${school.motto}`,
  description:
    "Manifestors School, Agbede, Ikorodu, Lagos State. Quality and affordable education with life skills for tomorrow’s responsible leaders.",
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Opt into dynamic rendering so the per-request CSP nonce from proxy.ts is applied to scripts.
  await connection();
  return (
    <html lang="en-NG">
      <body>{children}</body>
    </html>
  );
}
