"use client";

import Image from "next/image";
import Link from "next/link";
import { SiTelegram } from "react-icons/si";

import { ThemeToggle } from "@/components/theme-toggle";
import { ToolsNavDropdown } from "@/components/tools-nav-dropdown";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TELEGRAM_COMMUNITY_URL = "https://t.me/+lmWe8XgzmzU2NGY0";

export function SiteHeader() {
  return (
    <header
      data-site-header
      className={cn(
        "site-header sticky top-0 z-50 w-full shrink-0 print:hidden",
        "border-b border-border/80 bg-background/90 backdrop-blur-xl supports-backdrop-filter:bg-background/80",
      )}
    >
      <div className="relative">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-6 px-4 md:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 transition-opacity hover:opacity-80"
          >
            <Image
              src="/icon-512.png?v=mi-1"
              alt="MyIlliquid"
              width={36}
              height={36}
              className="size-8 rounded-lg object-cover md:size-9"
              priority
              unoptimized
            />
            <span
              className="text-sm font-medium tracking-tight text-foreground"
              aria-hidden
            >
              END
            </span>
          </Link>

          <nav
            className="flex flex-1 items-center justify-end gap-3 sm:gap-4"
            aria-label="Primary"
          >
            <ul className="flex items-center gap-4 sm:gap-6">
              <li>
                <ToolsNavDropdown />
              </li>
              <li>
                <Link
                  href="/work"
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  Work
                </Link>
              </li>
              <li>
                <Link
                  href="/#brief"
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  Brief
                </Link>
              </li>
            </ul>

            <div className="flex items-center gap-1.5 border-l border-border/80 pl-3 sm:pl-4">
              <a
                href={TELEGRAM_COMMUNITY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                aria-label="Join Telegram"
              >
                <SiTelegram className="size-3.5" />
              </a>
              <ThemeToggle className="border-transparent hover:border-border" />
            </div>

            <Link
              href="/tools"
              className={cn(
                buttonVariants({ size: "sm" }),
                "hidden rounded-full font-normal shadow-sm no-underline min-[400px]:inline-flex",
              )}
            >
              Free tools
            </Link>
          </nav>
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute bottom-0 left-1/2 z-[1] h-px w-screen max-w-none -translate-x-1/2 bg-border print:hidden dark:bg-white/8"
        />
      </div>
    </header>
  );
}
