import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AtelierNav } from "@/components/AtelierNav";
import { AuthProvider } from "@/components/AuthProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ATELIER — Digital Asset Library & Outfit Builder",
  description:
    "Local-first fashion & scene reference asset library, outfit composer, and multi-provider AI studio.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-[#f7f5f2] text-[#141311]"
      >
        <AuthProvider>
          <AtelierNav />
          <main className="flex-1">{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
