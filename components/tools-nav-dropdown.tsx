"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import { ToolIcon } from "@/components/tool-icon";
import { getVisibleTools } from "@/lib/tools";
import { cn } from "@/lib/utils";

const CLOSE_DELAY_MS = 240;
const MENU_W = 280; // matches w-[17.5rem]
const VIEW_PAD = 12;

type MenuPos = { top: number; left: number; width: number };

export function ToolsNavDropdown() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [pos, setPos] = useState<MenuPos | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const menuId = useId();
  const active = pathname.startsWith("/tools") || pathname.startsWith("/brief");

  const clearCloseTimer = () => {
    if (closeTimerRef.current != null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const openMenu = () => {
    clearCloseTimer();
    setOpen(true);
  };

  const scheduleClose = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
      closeTimerRef.current = null;
    }, CLOSE_DELAY_MS);
  };

  const updatePos = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    // Prefer aligning under the trigger; clamp so the panel never leaves the viewport.
    const width = Math.min(MENU_W, vw - VIEW_PAD * 2);
    let left = rect.right - width;
    left = Math.max(VIEW_PAD, Math.min(left, vw - width - VIEW_PAD));
    setPos({
      top: rect.bottom,
      left,
      width,
    });
  }, []);

  useEffect(() => {
    setMounted(true);
    return () => clearCloseTimer();
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePos();
  }, [open, updatePos]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      clearCloseTimer();
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        clearCloseTimer();
        setOpen(false);
      }
    };
    const onReposition = () => updatePos();

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [open, updatePos]);

  useEffect(() => {
    clearCloseTimer();
    setOpen(false);
  }, [pathname]);

  const menu =
    mounted && open && pos
      ? createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            className="fixed z-[80] max-w-[calc(100vw-1.5rem)]"
            style={{ top: pos.top, left: pos.left, width: pos.width }}
            onMouseEnter={openMenu}
            onMouseLeave={scheduleClose}
          >
            <div className="pt-2">
              <div
                className={cn(
                  "overflow-hidden rounded-xl border border-white/20",
                  "bg-white/55 shadow-[0_16px_40px_-18px_rgba(0,0,0,0.35)]",
                  "backdrop-blur-2xl backdrop-saturate-150",
                  "dark:border-white/12 dark:bg-black/45",
                  "dark:shadow-[0_22px_55px_-20px_rgba(0,0,0,0.9)]",
                )}
              >
                <ul className="py-1">
                  {getVisibleTools().map((tool) => {
                    const live = tool.status === "live";
                    const itemClass = cn(
                      "flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors",
                      live
                        ? "hover:bg-black/5 dark:hover:bg-white/8"
                        : "cursor-default opacity-50",
                    );

                    const content = (
                      <>
                        <span className="flex min-w-0 items-start gap-2.5">
                          <span
                            className={cn(
                              "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-border/80 bg-background/50",
                              !live && "opacity-70",
                            )}
                          >
                            <ToolIcon slug={tool.slug} />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[13px] leading-tight text-foreground">
                              {tool.title}
                            </span>
                            <span className="mt-0.5 block text-[11px] text-muted-foreground">
                              {tool.tag}
                            </span>
                          </span>
                        </span>
                        <span
                          className={cn(
                            "shrink-0 text-[10px] tracking-[0.14em] uppercase",
                            live
                              ? "font-medium text-emerald-600 dark:text-emerald-400"
                              : "text-muted-foreground",
                          )}
                        >
                          {live ? "Live" : "Soon"}
                        </span>
                      </>
                    );

                    return (
                      <li key={tool.slug} role="none">
                        {live ? (
                          <Link
                            href={tool.href}
                            role="menuitem"
                            className={itemClass}
                            onClick={() => {
                              clearCloseTimer();
                              setOpen(false);
                            }}
                          >
                            {content}
                          </Link>
                        ) : (
                          <div
                            role="menuitem"
                            aria-disabled="true"
                            className={itemClass}
                          >
                            {content}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <div className="border-t border-border/70 px-3.5 py-2.5 dark:border-white/10">
                  <Link
                    href="/tools"
                    role="menuitem"
                    className="text-[12px] text-muted-foreground transition-colors hover:text-foreground"
                    onClick={() => {
                      clearCloseTimer();
                      setOpen(false);
                    }}
                  >
                    View all tools →
                  </Link>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div
      ref={rootRef}
      className="relative"
      onMouseEnter={openMenu}
      onMouseLeave={scheduleClose}
    >
      <button
        type="button"
        className={cn(
          "inline-flex items-center gap-1 text-sm transition-colors hover:text-foreground",
          active || open ? "text-foreground" : "text-muted-foreground",
        )}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={menuId}
        onClick={() => {
          clearCloseTimer();
          if (open) {
            setOpen(false);
            router.push("/tools");
            return;
          }
          setOpen(true);
        }}
      >
        Tools
        <ChevronDown
          className={cn(
            "size-3.5 opacity-70 transition-transform duration-200",
            open && "rotate-180",
          )}
          strokeWidth={2.25}
          aria-hidden
        />
      </button>
      {menu}
    </div>
  );
}
