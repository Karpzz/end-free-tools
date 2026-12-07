"use client";

import { usePathname } from "next/navigation";

import { SiteHeader } from "@/components/site-header";

export function AppChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hideMarketingChrome = pathname.startsWith("/admin");

  return (
    <>
      {!hideMarketingChrome ? (
        <>
          <div
            className="pointer-events-none fixed inset-0 z-[60] border border-border"
            aria-hidden
          />
          <SiteHeader />
        </>
      ) : null}
      {children}
    </>
  );
}
