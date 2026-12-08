import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
import localFont from "next/font/local";

import { AppChrome } from "@/components/app-chrome";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

/** Local files — Turbopack next/font/google was breaking Raleway multi-weight. */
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

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://end.software",
  ),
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
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    shortcut: ["/icon.svg"],
    apple: [{ url: "/icon.svg" }],
  },
  openGraph: {
    type: "website",
    siteName: "END Free Tools",
    title: "END Free Tools",
    description:
      "Free creator tools from END Software. Editing, scripts, clips, research.",
  },
  twitter: {
    card: "summary",
    title: "END Free Tools",
    description:
      "Free creator tools from END Software. Editing, scripts, clips, research.",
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
