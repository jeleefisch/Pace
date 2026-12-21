"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navigationItems } from "./navigation";

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[#ECEBF2] bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] pt-1.5 backdrop-blur lg:hidden"
    >
      <ul className="mx-auto flex max-w-xl items-stretch justify-around">
        {navigationItems.map(({ label, href, icon: Icon }) => {
          const isActive = pathname === href;
          return (
            <li className="min-w-0 flex-1" key={href}>
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg px-0.5 text-[9px] font-medium leading-none ${
                  isActive ? "text-[#6658A0]" : "text-[#8D8B9E]"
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
