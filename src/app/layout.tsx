import { GoogleAnalytics } from "@next/third-parties/google";
import type { Metadata, Viewport } from "next";
import { Roboto } from "next/font/google";
import { AnimatedCornerLogo } from "@/components/AnimatedCornerLogo";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { PrototypeBar } from "@/components/prototype/PrototypeBar";
import { SourceOverlay } from "@/components/look/SourceOverlay";
// Note: @undp/data-viz styles are bundled with the components
import "./globals.css";

// https://fonts.google.com/specimen/Roboto
// 100 (Thin), 300 (Light), 400 (Regular), 500 (Medium), 700 (Bold), 800 (ExtraBold), 900 (Black)
const roboto = Roboto({
  weight: ["100", "300", "400", "500", "700", "800", "900"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://open.un.org"),
  title: {
    default: "UN Transparency Portal",
    template: "%s | UN Transparency Portal",
  },
  description:
    "The Transparency Portal at open.un.org provides access to financial information from across the UN System and the UN Secretariat. Explore contributions, organizations, locations, goals, budgets, field missions, and trust funds.",
  openGraph: {
    title: "UN Transparency Portal",
    description:
      "Access financial information from across the UN System and the UN Secretariat.",
    type: "website",
    locale: "en_US",
    siteName: "United Nations",
  },
  twitter: {
    card: "summary_large_image",
    title: "UN Transparency Portal",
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
        <AnimatedCornerLogo />
        <SiteHeader />
        <PrototypeBar />
        <main id="main-content" tabIndex={-1} className="flex-1">
          {children}
        </main>
        <SiteFooter />
        <SourceOverlay />
        <GoogleAnalytics gaId="G-XYZ" />
      </body>
    </html>
  );
}
