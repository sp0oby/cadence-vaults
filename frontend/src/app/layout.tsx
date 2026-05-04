import type { Metadata } from "next";
import { DM_Sans, JetBrains_Mono } from "next/font/google";

import { Providers } from "@/components/providers";
import { Header } from "@/components/header";
import "./globals.css";
import { cn } from "@/lib/utils";

const sans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-geist-sans",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Cadence",
  description:
    "Set-and-forget yield. ERC-4626 vaults with session-key automated deposits and full self-custody.",
  openGraph: {
    title: "Cadence",
    description: "Set-and-forget yield. ERC-4626 vaults with automated, self-custodial deposits.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Cadence",
    description: "Set-and-forget yield. ERC-4626 vaults with automated, self-custodial deposits.",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={cn(sans.variable, mono.variable, "font-sans")}>
      <body>
        <Providers>
          <div className="min-h-screen flex flex-col">
            <Header />
            <main className="flex-1">{children}</main>
            <footer className="border-t border-border py-6 mt-12">
              <div className="mx-auto max-w-7xl px-6 text-sm text-muted-foreground flex items-center justify-between">
                <span>© {new Date().getFullYear()} Cadence</span>
                <span className="font-mono">v0.1</span>
              </div>
            </footer>
          </div>
        </Providers>
      </body>
    </html>
  );
}
