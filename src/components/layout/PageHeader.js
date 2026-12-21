import { Bell } from "lucide-react";

export default function PageHeader({ title, description }) {
  return (
    <header className="flex min-h-[92px] items-center justify-between gap-4 border-b border-[#ECEBF2] bg-white px-5 py-4 sm:px-8 lg:px-10">
      <div className="min-w-0">
        <p className="text-xs font-medium text-[#9290A1]">Welcome back</p>
        <h1 className="mt-1 truncate text-xl font-semibold tracking-tight text-[#24213F] sm:text-[22px]">
          {title}
        </h1>
        <p className="mt-1 hidden text-sm text-[#8D8B9E] sm:block">{description}</p>
      </div>
      <button
        aria-label="Notifications"
        className="grid size-10 shrink-0 place-items-center rounded-xl border border-[#ECEBF2] bg-white text-[#77758A] transition-colors hover:bg-[#F8F7FB]"
        type="button"
      >
        <Bell aria-hidden="true" size={18} strokeWidth={1.8} />
      </button>
    </header>
  );
}
