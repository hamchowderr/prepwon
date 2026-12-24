import type { Metadata } from "next";
import { DM_Mono, Manrope, Newsreader } from "next/font/google";
import { connection } from "next/server";
import { KeyboardFocus } from "@/components/keyboard-focus";
import { UpdatedNotice } from "@/components/updated-notice";
import { appFontVariables } from "@/lib/app-fonts";
import "./globals.css";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  style: ["normal", "italic"],
  axes: ["opsz"],
  display: "swap",
});
const dmMono = DM_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-dm-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "prepwon: turn booked calls into signed clients", template: "%s · prepwon" },
  description:
    "prepwon learns each prospect's business before you meet, gives you the questions that fill the gaps, guides you through the call, and writes the follow-up.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // No page is made at build time, the not-found page included: its scripts need this request's one-time code.
  await connection();
  return (
    <html lang="en" suppressHydrationWarning className={`${manrope.variable} ${newsreader.variable} ${dmMono.variable} ${appFontVariables}`}>
      <body>
        <KeyboardFocus />
        <UpdatedNotice />
        {children}
      </body>
    </html>
  );
}
