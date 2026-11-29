import type { Metadata, Viewport } from "next";
import Script from "next/script";
import localFont from "next/font/local";
import { NavBar } from "@/components/NavBar";
import { Footer } from "@/components/Footer";
import "./globals.css";

// Fonts are self-hosted (src/fonts, latin subset from Google Fonts, all OFL)
// so builds never depend on reaching fonts.googleapis.com.
// Display: Sofia Sans Extra Condensed, used in black capitals (brand/fonts.md).
// Text and figures: Sofia Sans (tabular figures are on via body tnum).
const display = localFont({
  src: "../fonts/SofiaSansExtraCondensed-Variable.woff2",
  variable: "--font-display",
  weight: "1 1000",
  display: "swap",
});

const sans = localFont({
  src: "../fonts/SofiaSans-Variable.woff2",
  variable: "--font-sans",
  weight: "1 1000",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: "Matchday — fair-play football predictor",
    template: "%s | Matchday",
  },
  description:
    "Every fixture has a fate. A fair-play model reads 23 pre-match signals — no odds — across Europe's top five leagues. Research demo, not betting advice.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1B3FE4",
  viewportFit: "cover",
  interactiveWidget: "resizes-content", // Android: the keyboard shrinks the sheet instead of covering it
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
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
        <div className="relative mx-auto max-w-7xl px-3 sm:px-5">
          <NavBar />
          <main id="content">{children}</main>
          <Footer />
        </div>
      </body>
    </html>
  );
}
