import Image from "next/image";
import Link from "next/link";
import { SiInstagram, SiTelegram } from "react-icons/si";

import { Button } from "@/components/ui/button";

const TELEGRAM_COMMUNITY_URL = "https://t.me/+lmWe8XgzmzU2NGY0";
const INSTAGRAM_URL = "https://www.instagram.com/mr.iliquid/";

const navLinks = [
  { href: "/tools", label: "Tools" },
  { href: "/work", label: "Work" },
  { href: "/#brief", label: "Brief" },
  { href: TELEGRAM_COMMUNITY_URL, label: "Community", external: true },
];

const socialLinks = [
  {
    href: INSTAGRAM_URL,
    label: "Instagram",
    icon: <SiInstagram />,
  },
  {
    href: TELEGRAM_COMMUNITY_URL,
    label: "Telegram",
    icon: <SiTelegram />,
  },
];

export function Footer() {
  return (
    <footer className="mx-auto w-full max-w-5xl border-t border-border *:px-4 *:md:px-6">
      <div className="flex flex-col gap-6 py-8">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 transition-opacity hover:opacity-80"
          >
            <Image
              src="/icon-512.png?v=mi-1"
              alt="END"
              width={28}
              height={28}
              className="size-7 rounded-lg object-cover"
              unoptimized
            />
            <span className="text-sm font-medium tracking-tight text-foreground">
              END
            </span>
          </Link>
          <div className="flex items-center">
            {socialLinks.map(({ href, label, icon }) => (
              <Button
                key={label}
                size="icon"
                variant="ghost"
                render={
                  <a
                    aria-label={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
                nativeButton={false}
              >
                {icon}
              </Button>
            ))}
          </div>
        </div>

        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-4 text-sm font-medium text-muted-foreground md:gap-6">
            {navLinks.map((link) => (
              <li key={link.label}>
                {link.external ? (
                  <a
                    className="hover:text-foreground"
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {link.label}
                  </a>
                ) : (
                  <Link className="hover:text-foreground" href={link.href}>
                    {link.label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="flex items-center justify-between gap-4 border-t border-border py-4 text-sm text-muted-foreground">
        <p>&copy; {new Date().getFullYear()} END Software</p>
        <p className="text-xs sm:text-sm">Free tools from END</p>
      </div>
    </footer>
  );
}
