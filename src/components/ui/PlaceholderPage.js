import { ArrowUpRight } from "lucide-react";
import Badge from "./Badge";
import Card from "./Card";

export default function PlaceholderPage({ description, icon: Icon, label }) {
  return (
    <div className="mx-auto max-w-3xl">
      <Card className="overflow-hidden">
        <div className="flex flex-col items-center px-6 py-14 text-center sm:px-12 sm:py-20">
          <span className="grid size-14 place-items-center rounded-2xl bg-[#EAE6F7] text-[#7566B3]">
            <Icon aria-hidden="true" size={25} strokeWidth={1.8} />
          </span>
          <Badge className="mt-5">Coming soon</Badge>
          <h2 className="mt-4 text-xl font-semibold tracking-tight text-[#24213F]">
            {label} will live here
          </h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-[#89879A]">{description}</p>
          <div className="mt-7 inline-flex items-center gap-1.5 text-xs font-medium text-[#7566B3]">
            More ways to stay on track
            <ArrowUpRight aria-hidden="true" size={14} />
          </div>
        </div>
      </Card>
    </div>
  );
}
