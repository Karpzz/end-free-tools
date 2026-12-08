"use client";

import Image from "next/image";
import Link from "next/link";

import { ThemeToggle } from "@/components/theme-toggle";
import { ToolsNavDropdown } from "@/components/tools-nav-dropdown";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function SiteHeader() {
  return (
    <header
      data-site-header
      className={cn(
        "site-header sticky top-0 z-50 w-full shrink-0 print:hidden",
        "bg-background",
        "dark:border-b dark:border-white/5 dark:bg-background/55 dark:shadow-[inset_0_-1px_0_rgba(255,255,255,0.04)] dark:backdrop-blur-xl dark:supports-backdrop-filter:bg-background/40",
      )}
    >
      <div className="relative">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-6 px-4 md:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 transition-opacity hover:opacity-80"
          >
            <Image
              src="/icon.svg"
              alt="END"
              width={36}
              height={36}
              className="size-8 rounded-lg object-cover md:size-9"
              priority
            />
            <span
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
              aria-hidden
            >
              END
            </span>
          </Link>

          <nav
            className="flex flex-1 items-center justify-end gap-4 sm:gap-8"
            aria-label="Primary"
          >
            <ul className="flex items-center gap-4 sm:gap-6">
              <li>
                <ToolsNavDropdown />
              </li>
              <li>
                <Link
                  href="/#work"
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
            <ThemeToggle />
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
