"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { navigationItems } from "./navigation";

export default function Sidebar({ mobile = false, onNavigate }) {
  const pathname = usePathname();

  return (
    <aside className={`flex min-h-full flex-col px-5 py-6 ${mobile ? "" : "fixed inset-y-0 left-0 z-30 hidden w-[14.5rem] overflow-y-auto border-r border-line bg-paper py-7 lg:flex"}`}>
      <div className="flex items-center justify-between gap-2">
        <Link href="/" onClick={onNavigate} className="flex min-w-0 items-center gap-3 rounded-control px-2" aria-label="Pace dashboard">
          <Image src="/pace-mark.svg" alt="" width={40} height={40} className="size-10 shrink-0" priority />
          <span>
            <span className="block font-display text-[25px] leading-none font-medium tracking-tight text-ink">Pace</span>
            <span className="mt-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
              Personal finance
            </span>
          </span>
        </Link>
        {mobile && (
          <form method="dialog">
            <button
              aria-label="Close navigation"
              className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface text-muted transition-colors hover:border-purple/35 hover:bg-tint hover:text-purple"
              type="submit"
            >
              <X aria-hidden="true" size={18} />
            </button>
          </form>
        )}
      </div>

      <p className="mb-2.5 mt-9 px-3 text-sm font-bold uppercase tracking-[0.08em] text-muted">
        Workspace
      </p>
      <nav aria-label="Main navigation" className="space-y-1">
        {navigationItems.map(({ label, href, icon: Icon }) => {
          const isActive = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? "page" : undefined}
              onClick={onNavigate}
              className={`flex min-h-11 items-center gap-3 rounded-control border px-3 text-sm transition-[background-color,border-color,color] duration-200 ease-pace active:bg-selection ${
                isActive
                  ? "border-[#e3d8f1] bg-selection font-extrabold text-purple-deep"
                  : "border-transparent font-semibold text-muted hover:bg-tint hover:text-purple"
              }`}
            >
              <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto rounded-panel border border-line bg-tint p-4">
        <p className="font-display text-lg font-medium text-purple-deep">Small steps, big goals</p>
        <p className="mt-1.5 text-xs leading-5 text-muted">
          Every shift brings your plans a little closer.
        </p>
      </div>
      <div className="mt-5 flex items-center gap-3 border-t border-line px-2 pt-5">
        <span className="grid size-9 place-items-center rounded-full bg-blue-tint text-xs font-bold text-blue-ink">
          JL
        </span>
        <span className="min-w-0">
          <span className="block truncate text-xs font-bold text-ink">My workspace</span>
          <span className="mt-0.5 block text-[11px] text-muted">Personal account</span>
        </span>
      </div>
    </aside>
  );
}
