"use client";

import { usePathname } from "next/navigation";

import { Footer } from "@/components/footer";
import { SiteHeader } from "@/components/site-header";

export function AppChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hideMarketingChrome = pathname.startsWith("/admin");
  const showFooter = pathname === "/";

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
      {showFooter ? <Footer /> : null}
    </>
  );
}
