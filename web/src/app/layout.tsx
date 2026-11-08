import type { Metadata, Viewport } from "next";
import Script from "next/script";
import localFont from "next/font/local";
import { NavBar } from "@/components/NavBar";
import { Footer } from "@/components/Footer";
import "./globals.css";

// Fonts are self-hosted (src/fonts, latin subset from Google Fonts, all OFL)
// so builds never depend on reaching fonts.googleapis.com.
// Display: Archivo variable — weight 100–900 and width 62–125%, used heavy +
// condensed (.font-display) and heavy + wide (.font-poster).
const display = localFont({
  src: "../fonts/Archivo-Variable.woff2",
  variable: "--font-display",
  weight: "100 900",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
});

const mono = localFont({
  src: [
    { path: "../fonts/IBMPlexMono-400.woff2", weight: "400" },
    { path: "../fonts/IBMPlexMono-500.woff2", weight: "500" },
    { path: "../fonts/IBMPlexMono-600.woff2", weight: "600" },
  ],
  variable: "--font-mono",
  display: "swap",
});

const sans = localFont({
  src: "../fonts/InterTight-Variable.woff2",
  variable: "--font-sans",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: "Matchday Fate — fair-play football predictor",
    template: "%s | Matchday Fate",
  },
  description:
    "Every fixture has a fate. A fair-play model reads 23 pre-match signals — no odds — across Europe's top five leagues. Research demo, not betting advice.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1B3FE4",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${mono.variable} ${sans.variable}`}>
      <body className="min-h-screen font-sans text-ink antialiased" suppressHydrationWarning>
        {process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN && (
          <Script
            defer
            data-domain={process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN}
            src="https://plausible.io/js/script.js"
          />
        )}
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:font-mono focus:text-xs focus:text-cream"
        >
          Skip to content
        </a>
        <div className="relative mx-auto max-w-7xl px-3 pb-3 sm:px-5">
          <NavBar />
          <main id="content">{children}</main>
          <Footer />
        </div>
      </body>
    </html>
  );
}
