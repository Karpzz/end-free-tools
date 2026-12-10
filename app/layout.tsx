import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
import localFont from "next/font/local";

import { AppChrome } from "@/components/app-chrome";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

/** Local files - Turbopack next/font/google was breaking Raleway multi-weight. */
const raleway = localFont({
  src: [
    {
      path: "../public/caption-fonts/Raleway-Regular.woff2",
      weight: "300",
      style: "normal",
    },
    {
      path: "../public/caption-fonts/Raleway-Regular.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../public/caption-fonts/Raleway-Medium.ttf",
      weight: "500",
      style: "normal",
    },
    {
      path: "../public/caption-fonts/Raleway-SemiBold.woff2",
      weight: "600",
      style: "normal",
    },
    {
      path: "../public/caption-fonts/Raleway-Bold.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-raleway",
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  "https://freesoftwaretooling.netlify.app";

const OG_IMAGE = new URL("/icon-512.png?v=mi-1", SITE_URL).toString();

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "END Free Tools",
    template: "%s | END Free Tools",
  },
  description:
    "Free creator tools from END Software. Editing workflow, viral scripts, clip machine, and competitor research.",
  applicationName: "END Free Tools",
  authors: [{ name: "END Software" }],
  creator: "END Software",
  keywords: [
    "END Software",
    "free tools",
    "editing workflow",
    "viral scripts",
    "clip generator",
    "competitor research",
    "short form video",
  ],
  icons: {
    icon: [
      { url: "/icon-512.png?v=mi-1", type: "image/png", sizes: "512x512" },
      { url: "/icon.svg?v=mi-1", type: "image/svg+xml" },
      { url: "/favicon.svg?v=mi-1", type: "image/svg+xml" },
      { url: "/favicon.ico?v=mi-1", sizes: "any" },
    ],
    shortcut: ["/icon-512.png?v=mi-1"],
    apple: [
      {
        url: "/apple-touch-icon.png?v=mi-1",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  openGraph: {
    type: "website",
    siteName: "END Free Tools",
    title: "END Free Tools",
    description:
      "Free creator tools from END Software. Editing, scripts, clips, research.",
    url: SITE_URL,
    images: [{ url: OG_IMAGE, width: 512, height: 512 }],
  },
  twitter: {
    card: "summary",
    title: "END Free Tools",
    description:
      "Free creator tools from END Software. Editing, scripts, clips, research.",
    images: [OG_IMAGE],
  },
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
      className={`${raleway.variable} ${geistMono.variable} light h-full antialiased`}
    >
      <body className="relative flex min-h-full flex-col font-light">
        <ThemeProvider>
          <AppChrome>{children}</AppChrome>
        </ThemeProvider>
      </body>
    </html>
  );
}
