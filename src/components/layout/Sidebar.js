"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { WalletCards } from "lucide-react";
import { navigationItems } from "./navigation";

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-[#ECEBF2] bg-white px-5 py-7 lg:flex">
      <Link href="/" className="flex items-center gap-3 px-2" aria-label="PB Tracker dashboard">
        <span className="grid size-10 place-items-center rounded-xl bg-[#7566B3] text-white shadow-[0_5px_12px_rgba(117,102,179,0.25)]">
          <WalletCards aria-hidden="true" size={21} />
        </span>
        <span>
          <span className="block text-[17px] font-semibold tracking-tight text-[#24213F]">PB Tracker</span>
          <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9997A8]">
            Personal finance
          </span>
        </span>
      </Link>

      <p className="mb-3 mt-10 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A19FAF]">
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
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors ${
                isActive
                  ? "bg-[#EAE6F7] text-[#6658A0]"
                  : "text-[#77758A] hover:bg-[#F7F6FA] hover:text-[#34314E]"
              }`}
            >
              <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto rounded-2xl bg-[#F7F5FC] p-4">
        <p className="text-xs font-semibold text-[#403B63]">Small steps, big goals</p>
        <p className="mt-1.5 text-xs leading-5 text-[#89869F]">
          Every shift brings your plans a little closer.
        </p>
      </div>
      <div className="mt-5 flex items-center gap-3 border-t border-[#F0EFF5] px-2 pt-5">
        <span className="grid size-9 place-items-center rounded-full bg-[#E8F0FA] text-xs font-semibold text-[#6684B7]">
          JL
        </span>
        <span className="min-w-0">
          <span className="block truncate text-xs font-semibold text-[#34314E]">My workspace</span>
          <span className="mt-0.5 block text-[11px] text-[#9694A4]">Personal account</span>
        </span>
      </div>
    </aside>
  );
}
