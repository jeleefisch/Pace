"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Sparkles, UserRound, X } from "lucide-react";
import { navigationItems } from "./navigation";
import OrbitArt from "@/components/ui/OrbitArt";

export default function Sidebar({ mobile = false, onNavigate }) {
  const pathname = usePathname();

  return (
    <aside className={`flex min-h-full flex-col px-5 py-6 ${mobile ? "" : "fixed inset-y-0 left-0 z-30 hidden w-[14.5rem] overflow-y-auto border-r border-line bg-paper/65 py-7 shadow-panel backdrop-blur-xl lg:flex"}`}>
      <div className="flex items-center justify-between gap-2">
        <Link href="/" onClick={onNavigate} className="flex min-w-0 items-center gap-3 rounded-control px-2" aria-label="Pace dashboard">
          <Image src="/pace-mark.svg" alt="" width={40} height={40} className="size-10 shrink-0" priority />
          <span className="block min-w-0">
            <svg aria-hidden="true" viewBox="0 0 162 58" className="block w-[88px] fill-ink">
              <path fillRule="evenodd" d="M1 0h21c11.2 0 18.5 7 18.5 17.6S33 35 22 35H10v21H1V0Zm9 8v19h11.2c6.4 0 10.3-3.6 10.3-9.4S27.6 8 21.2 8H10Z" />
              <path fillRule="evenodd" d="M81 18v38h-8.7v-4.6c-2.8 3.7-7 5.5-12.1 5.5-10.4 0-18.2-8.5-18.2-20s7.8-20 18.2-20c5.1 0 9.3 1.9 12.1 5.6V18H81ZM61.5 25c-6.2 0-10.7 4.8-10.7 11.9S55.3 49 61.5 49s10.8-5 10.8-12.1S67.7 25 61.5 25Z" />
              <path d="M106.4 57c-11.4 0-20-8.6-20-20s8.6-20 20-20c6.1 0 11.5 2.5 15.1 6.7l-5.7 5.8c-2.4-2.8-5.4-4.3-9.4-4.3-6.5 0-11.2 4.8-11.2 11.8 0 6.9 4.7 11.8 11.2 11.8 4 0 7-1.5 9.4-4.4l5.7 5.9c-3.6 4.2-9 6.7-15.1 6.7Z" />
              <path fillRule="evenodd" d="M143.4 57c-12 0-20.5-8.5-20.5-20.1 0-11.4 8.5-20 19.6-20 10.6 0 18 7.8 18 18.9 0 1.4-.1 2.7-.4 4.1h-28.3c1.1 5.8 5.4 9.2 11.7 9.2 4.1 0 7.7-1.5 10.2-4.4l5.4 5.5c-3.8 4.4-9.5 6.8-15.7 6.8ZM132 33h20.1c-.9-5.3-4.2-8.3-9.7-8.3-5.4 0-9.3 3.2-10.4 8.3Z" />
            </svg>
            <span className="mt-0.5 block whitespace-nowrap text-sm font-semibold text-muted">Personal finance</span>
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
        {navigationItems.map(({ label, href, icon: Icon, children }) => {
          const isActive = pathname === href;
          const sectionActive = isActive || children?.some((item) => item.href === pathname);
          return (
            <div key={href}>
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                onClick={onNavigate}
                className={`relative isolate flex min-h-11 min-w-0 items-center gap-3 rounded-control border px-3 text-sm transition-[background-color,border-color,color] duration-200 ease-pace active:bg-selection ${
                  sectionActive
                    ? "border-[#e3d8f1] font-extrabold text-purple-deep"
                    : "border-transparent font-semibold text-muted hover:bg-tint hover:text-purple"
                }`}
              >
                <span aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-pace-active transition-opacity duration-200 ease-pace ${isActive ? "opacity-100" : sectionActive ? "opacity-65" : "opacity-0"}`} />
                <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
                {label}
                <span aria-hidden="true" className={`ml-auto size-1.5 shrink-0 rounded-full bg-purple transition-[scale,opacity] duration-200 ease-pace ${isActive ? "scale-100 opacity-100" : "motion-safe:scale-50 opacity-0"}`} />
              </Link>
              {children && <ul className="ml-5 mt-1 space-y-0.5 border-l border-line pl-2">
                {children.map(({ label: childLabel, href: childHref, icon: ChildIcon }) => {
                  const childActive = pathname === childHref;
                  return <li key={childHref}><Link href={childHref} aria-current={childActive ? "page" : undefined} onClick={onNavigate} className={`relative isolate flex min-h-10 min-w-0 items-center gap-2.5 rounded-control border px-3 text-sm transition-[background-color,border-color,color] duration-200 ease-pace ${childActive ? "border-[#e3d8f1] font-extrabold text-purple-deep" : "border-transparent font-semibold text-muted hover:bg-tint hover:text-purple"}`}><span aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-pace-active transition-opacity duration-200 ease-pace ${childActive ? "opacity-100" : "opacity-0"}`} /><ChildIcon aria-hidden="true" size={16} strokeWidth={1.8} />{childLabel}<span aria-hidden="true" className={`ml-auto size-1.5 shrink-0 rounded-full bg-purple transition-[scale,opacity] duration-200 ease-pace ${childActive ? "scale-100 opacity-100" : "motion-safe:scale-50 opacity-0"}`} /></Link></li>;
                })}
              </ul>}
            </div>
          );
        })}
      </nav>

      <div className="mt-auto pt-7">
        <div className="relative isolate overflow-hidden rounded-panel border border-line bg-pace-mist p-4 text-sm shadow-panel">
          <OrbitArt className="absolute -top-20 -right-16 -z-10 w-56 text-purple/25" />
          <span className="mb-2.5 block text-purple"><Sparkles aria-hidden="true" size={16} /></span>
          <p className="font-display text-xl leading-tight font-medium">Small steps, big goals.</p>
          <p className="mt-1 leading-5 text-muted">Every shift brings your plans a little closer.</p>
        </div>
      </div>
      <div className="mt-5 flex items-center gap-3 border-t border-line px-2 pt-5">
        <span className="grid size-9 place-items-center rounded-full bg-blue-tint text-blue-ink">
          <UserRound aria-hidden="true" size={17} strokeWidth={1.7} />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-xs font-bold text-ink">My workspace</span>
          <span className="mt-0.5 block text-[11px] text-muted">Personal account</span>
        </span>
      </div>
    </aside>
  );
}
