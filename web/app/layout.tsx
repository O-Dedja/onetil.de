import type { Metadata } from "next";
import { Nav } from "@/components/ui/Nav";
import { ConceptGuide } from "@/components/ui/ConceptGuide";
import { Footer } from "@/components/ui/Footer";

// Fonts are vendored via @fontsource rather than next/font/google: the
// three weights below are the entire type system, pinned in
// package-lock and fetched once at install time. The build never
// depends on Google's servers being reachable, at build time or at
// request time — one fewer thing that can go dark in twenty years.
import "@fontsource/libre-caslon-text/400.css";
import "@fontsource/libre-caslon-text/400-italic.css";
import "@fontsource/libre-caslon-text/700.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "katex/dist/katex.min.css";
import "./globals.css";

const DESCRIPTION =
  "A mathematical notebook, a forecasting laboratory, a philosophical cabinet. Statistics, econometrics, and open data, treated honestly.";

export const metadata: Metadata = {
  metadataBase: new URL("https://onetil.de"),
  title: {
    default: "onetil.de",
    template: "%s — onetil.de",
  },
  description: DESCRIPTION,
  openGraph: {
    title: "onetil.de",
    description: DESCRIPTION,
    url: "https://onetil.de",
    siteName: "onetil.de",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "onetil.de",
    description: DESCRIPTION,
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: `(function(){try{var t=localStorage.getItem('onetil-theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}})()` }} />
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <ConceptGuide>
          <Nav />
          <main id="main">{children}</main>
          <Footer />
        </ConceptGuide>
      </body>
    </html>
  );
}
