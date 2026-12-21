import Image from "next/image";
import Link from "next/link";
import { Bell, CalendarDays, Menu } from "lucide-react";
import { useEffect, useState } from "react";

function IconButton({ label, children, onClick }) {
  return (
    <button
      aria-label={label}
      className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface text-muted transition-[background-color,border-color,color,scale] duration-200 ease-pace hover:border-purple/35 hover:bg-tint hover:text-purple active:scale-[.97]"
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

export default function PageHeader({ title, description, onOpenNavigation }) {
  const [today, setToday] = useState(null);
  useEffect(() => {
    // Read device-local month after hydration to keep the server markup stable.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(new Date());
  }, []);
  const monthLabel = today ? new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric" }).format(today) : "";

  return (
    <header className="bg-workspace">
      <div className="mx-auto max-w-[1410px] px-5 sm:px-8 xl:px-10">
        <div className="flex items-center justify-between gap-3 border-b border-line py-2.5 lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <IconButton label="Open workspace navigation" onClick={onOpenNavigation}>
              <Menu aria-hidden="true" size={19} />
            </IconButton>
            <Link href="/" className="inline-flex min-h-11 min-w-0 items-center gap-2.5 rounded-control px-1" aria-label="Pace dashboard">
              <Image src="/pace-mark.svg" alt="" width={32} height={32} className="size-8 shrink-0" priority />
              <span className="font-display text-2xl font-medium leading-none tracking-tight text-ink">Pace</span>
            </Link>
          </div>
          <IconButton label="Notifications">
            <Bell aria-hidden="true" size={18} strokeWidth={1.8} />
          </IconButton>
        </div>

        <div className="flex items-center justify-between gap-4 pt-7 pb-5 sm:pt-9 sm:pb-6">
          <div key={title} className="min-w-0 motion-safe:animate-pace-reveal">
            <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.08em] text-purple">
              <span aria-hidden="true" className="h-px w-5 bg-purple/55" />
              Welcome back
            </p>
            <h1 className="mt-2 truncate font-display text-[clamp(3rem,5.6vw,4.65rem)] font-medium leading-[0.89] tracking-[-0.055em] text-ink">
              {title}<span aria-hidden="true" className="text-purple">.</span>
            </h1>
            <p className="mt-2.5 text-sm leading-6 text-muted sm:text-base">{description}</p>
          </div>
          <div className="hidden shrink-0 items-center gap-2.5 self-start lg:flex">
            {today && <time dateTime={`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface/80 px-4 text-sm font-bold text-muted"><CalendarDays aria-hidden="true" size={16} className="text-purple" />{monthLabel}</time>}
            <IconButton label="Notifications">
              <Bell aria-hidden="true" size={18} strokeWidth={1.8} />
            </IconButton>
          </div>
        </div>
      </div>
    </header>
  );
}
