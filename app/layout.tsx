import type { Metadata } from "next";
import { cookies } from "next/headers";
import { connection } from "next/server";
import "./globals.css";
import "./theme.css";
import { school } from "@/data/school";
import ThemeToggle from "@/components/layout/ThemeToggle";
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
  const savedTheme = (await cookies()).get("manifestors-theme")?.value;
  const theme = savedTheme === "dark" ? "dark" : "light";

  return (
    <html lang="en-NG" data-theme={theme} data-scroll-behavior="smooth">
      <body>
        {children}
        <ThemeToggle initialTheme={theme} />
      </body>
    </html>
  );
}
