import { GoogleAnalytics } from "@next/third-parties/google";
import type { Metadata, Viewport } from "next";
import { Roboto } from "next/font/google";
import Script from "next/script";
import { renamePanelHashScript } from "@/lib/renamedPanelCodes";
import { AnimatedCornerLogo } from "@/components/AnimatedCornerLogo";
import { ChartTooltipTouchDismiss } from "@/components/charts/ChartTooltipTouchDismiss";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SourceOverlayLoader } from "@/components/sources/SourceOverlayLoader";
// Note: @undp/data-viz styles are bundled with the components
import "./globals.css";
import "./panel-focus.css";

// https://fonts.google.com/specimen/Roboto
// 100 (Thin), 300 (Light), 400 (Regular), 500 (Medium), 700 (Bold), 800 (ExtraBold), 900 (Black)
const roboto = Roboto({
  weight: ["100", "300", "400", "500", "700", "800", "900"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://open.un.org"),
  title: {
    default: "Open UN · resources and expenditure of the UN",
    template: "%s | Open UN",
  },
  description:
    "Open UN (open.un.org) provides access to financial information from across the UN System and the UN Secretariat. Explore contributions, organizations, locations, goals, budgets, field missions, and trust funds.",
  openGraph: {
    title: "Open UN",
    description:
      "Access financial information from across the UN System and the UN Secretariat.",
    type: "website",
    locale: "en_US",
    siteName: "United Nations",
  },
  twitter: {
    card: "summary_large_image",
    title: "Open UN",
    description:
      "Access financial information from across the UN System and the UN Secretariat.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#009edb",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${roboto.className} antialiased`}>
      <body className="flex min-h-screen flex-col bg-background text-foreground">
        {/* The first focusable element of every page. */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:rounded focus:bg-white focus:px-4 focus:py-2 focus:text-un-blue focus:ring-2 focus:ring-un-blue focus:outline-none"
        >
          Skip to main content
        </a>
        <AnimatedCornerLogo />
        <SiteHeader />
        <main id="main-content" tabIndex={-1} className="flex-1">
          {children}
        </main>
        <SiteFooter />
        {/* Old panel links with a renamed entity code (DCO -> RCS). */}
        <Script id="renamed-panel-codes" strategy="beforeInteractive">
          {renamePanelHashScript}
        </Script>
        <SourceOverlayLoader />
        <ChartTooltipTouchDismiss />
        <GoogleAnalytics gaId="G-XYZ" />
        <Script
          src="https://cloud.umami.is/script.js"
          data-website-id="bc57c42f-f628-4e5a-bfa6-8c720cb3fe4c"
          data-domains="open.un.org"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
