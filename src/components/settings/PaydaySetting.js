"use client";

import { CalendarDays } from "lucide-react";
import { usePaceData } from "@/components/data/PaceDataProvider";
import { formatShiftDate } from "@/lib/dashboard-data";
import Card from "@/components/ui/Card";
import DatePickerField from "@/components/ui/DatePickerField";
import OrbitArt from "@/components/ui/OrbitArt";

export default function PaydaySetting() {
  const { nextPayday, saveNextPayday, storageStatus } = usePaceData();

  return (
    <Card className="relative isolate max-w-2xl overflow-hidden p-5 sm:p-7">
      <OrbitArt className="absolute -top-20 -right-24 -z-10 w-64 text-purple/10" />
      <div className="relative flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint text-purple"><CalendarDays aria-hidden="true" size={18} /></span>
        <div><h2 className="font-display text-2xl font-medium">Payday schedule</h2><p className="mt-1 text-sm leading-6 text-muted">Choose your next payday. Pace repeats it every 14 days from that date and saves it in this browser.</p></div>
      </div>
      <div className="mt-6 max-w-sm">
        <DatePickerField id="next-payday" label="Next payday" value={nextPayday} onChange={saveNextPayday} disabled={storageStatus === "loading"} />
      </div>
      <p className="mt-4 text-sm text-muted">{nextPayday ? `Repeats every 14 days from ${formatShiftDate(nextPayday)}.` : "Set your payday"}</p>
      <p className="mt-4 border-t border-line pt-4 text-sm leading-6 text-muted">The dashboard estimate is the total of all unpaid shifts. Payday cutoff dates have not been set.</p>
      {storageStatus === "corrupt" && <p role="alert" className="mt-3 rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Saved browser data could not be read and was left untouched. This setting will not be written until that data is repaired.</p>}
      {storageStatus === "unavailable" && <p role="status" className="mt-3 rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Browser storage is unavailable. The selected date may not remain after this page closes.</p>}
    </Card>
  );
}
