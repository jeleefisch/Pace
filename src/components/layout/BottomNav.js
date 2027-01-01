"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navigationItems } from "./navigation";

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line/80 bg-paper/90 px-1 pb-[max(env(safe-area-inset-bottom),0.35rem)] pt-1.5 shadow-[0_-8px_24px_#32234308] backdrop-blur-xl lg:hidden"
    >
      <ul className="mx-auto flex max-w-xl items-stretch justify-around">
        {navigationItems.map(({ label, href, icon: Icon }) => {
          const isActive = pathname === href;
          return (
            <li className="min-w-0 flex-1" key={href}>
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex min-h-12 flex-col items-center justify-center gap-1 rounded-control px-0.5 text-[9px] font-bold leading-none transition-[background-color,color,scale] duration-200 active:scale-95 ${
                  isActive ? "bg-selection text-purple-deep" : "text-muted hover:bg-tint"
                }`}
              >
                <Icon aria-hidden="true" size={17} strokeWidth={isActive ? 2.2 : 1.8} />
                <span className="max-w-full truncate">{label === "13th Month" ? "13th" : label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
