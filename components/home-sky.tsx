"use client";

import Image from "next/image";

import { useTheme } from "@/components/theme-provider";

export function HomeSky() {
  const { theme } = useTheme();
  const src = theme === "dark" ? "/end-sky-dark.jpg" : "/end-sky-bg-v3.jpg";

  return (
    <div
      className="pointer-events-none absolute inset-x-0 -top-14 z-[5] h-[min(320px,42vh)] min-h-[280px] overflow-hidden select-none"
      aria-hidden
    >
      <div className="relative h-full w-full opacity-[0.42] dark:opacity-[0.72] [mask-image:linear-gradient(to_bottom,black_0%,black_28%,rgba(0,0,0,0.72)_52%,rgba(0,0,0,0.28)_78%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_bottom,black_0%,black_28%,rgba(0,0,0,0.72)_52%,rgba(0,0,0,0.28)_78%,transparent_100%)]">
        <Image
          src={src}
          alt=""
          fill
          sizes="100vw"
          className="object-cover object-top"
          priority
          unoptimized
        />
      </div>
    </div>
  );
}
