import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

// Studio type: Geist for everything, Geist Mono for figures only (see
// `type-figure` / `type-stat` in globals.css). Same pairing as the marketing
// site in www/.
const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "SqFt", template: "%s | SqFt" },
  description: "Flooring contractor estimating, invoicing and scheduling",
  manifest: "/manifest.json",
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "SqFt",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F7F5" },
    { media: "(prefers-color-scheme: dark)", color: "#0F1012" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      // globals.css smooth-scrolls in-page anchors; this tells Next to turn it
      // off during route changes.
      data-scroll-behavior="smooth"
      // The theme script below sets data-theme before hydration.
      suppressHydrationWarning
      className={`h-full antialiased ${geist.variable} ${geistMono.variable}`}
    >
      {/* Inline script prevents a flash of the wrong theme. No stored choice
          means "follow the OS", which the CSS handles on its own. */}
      <head>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: intentional inline script for no-flash theme
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('theme');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t;}catch(e){}})()`,
          }}
        />
      </head>
      <body className="min-h-full overflow-x-hidden">{children}</body>
    </html>
  );
}
