"use client";

import { useState } from "react";
import { CalendarDays, Check, Pencil, Plus, Trash2 } from "lucide-react";
import { useShifts } from "@/lib/hooks/useShifts";
import { formatMoney, formatShiftDate, formatShiftWeekday } from "@/lib/dashboard-data";
import Badge from "@/components/ui/Badge";
import Card from "@/components/ui/Card";
import ShiftDialog from "@/components/work-log/ShiftDialog";
import EmptyStatePanel from "@/components/ui/EmptyStatePanel";

export default function WorkLog() {
  const { shifts, storageStatus, addShift, updateShift, deleteShift, setShiftPaid, playSound, celebrate } = useShifts();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingShift, setEditingShift] = useState(null);

  function openAdd() {
    setEditingShift(null);
    setDialogOpen(true);
  }

  function openEdit(shift) {
    setEditingShift(shift);
    setDialogOpen(true);
  }

  async function saveShift(shift) {
    const isFirstShift = !editingShift && shifts.length === 0;
    const saved = await (editingShift ? updateShift(shift) : addShift(shift));
    if (!saved) return false;
    playSound("shift");
    if (isFirstShift) celebrate("shift");
    setDialogOpen(false);
    return true;
  }

  async function togglePaid(shift) {
    const paid = !shift.paid;
    if (await setShiftPaid(shift.id, paid) && paid) {
      playSound("paid");
      celebrate("paid");
    }
  }

  async function confirmDelete(shift) {
    if (!window.confirm(`Delete the ${shift.shiftType} shift on ${formatShiftDate(shift.date)}? This cannot be undone.`)) return;
    await deleteShift(shift.id);
  }

  const orderedShifts = [...shifts].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="pace-stagger space-y-5 sm:space-y-6">
      {storageStatus === "corrupt" && <p role="alert" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Stored Pace data is malformed or from a newer version. It was left untouched, and new shifts cannot be saved until the data is readable by this version.</p>}
      {storageStatus === "unavailable" && <p role="status" className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Browser storage is unavailable or blocked. Changes cannot be saved here.</p>}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-6">
          <div><h2 className="font-display text-2xl font-medium">Work Shifts</h2><p className="mt-1 text-sm text-muted">Add and manage your 8-hour shifts.</p></div>
          <button type="button" disabled={storageStatus === "loading"} onClick={openAdd} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-purple-deep disabled:cursor-wait disabled:opacity-60"><Plus aria-hidden="true" size={17} />Add Shift</button>
        </div>
        {orderedShifts.length ? <ul>{orderedShifts.map((shift) => (
          <li key={shift.id} className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-4 sm:flex-nowrap sm:px-6">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint text-purple"><CalendarDays aria-hidden="true" size={17} /></span>
            <div className="min-w-0 flex-1">
              <p className="font-bold">{formatShiftDate(shift.date)}</p>
              <p className="text-sm text-muted">{formatShiftWeekday(shift.date)} · {shift.shiftType === "night" ? "Night" : "Day"} · 8 hours · {shift.overtimeHours || 0} OT hours</p>
            </div>
            <div className="min-w-24 text-left sm:text-right"><p className="font-bold tabular-nums">{formatMoney(shift.amount)}</p><Badge>{shift.paid ? "Paid" : "Unpaid"}</Badge></div>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:justify-end">
              <button type="button" onClick={() => togglePaid(shift)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-bold text-purple-deep hover:bg-tint"><Check aria-hidden="true" size={14} />Mark {shift.paid ? "unpaid" : "paid"}</button>
              <button type="button" onClick={() => openEdit(shift)} aria-label={`Edit shift on ${formatShiftDate(shift.date)}`} className="grid size-10 place-items-center rounded-full border border-line text-purple-deep hover:bg-tint"><Pencil aria-hidden="true" size={15} /></button>
              <button type="button" onClick={() => confirmDelete(shift)} aria-label={`Delete shift on ${formatShiftDate(shift.date)}`} className="grid size-10 place-items-center rounded-full border border-line text-red-700 hover:bg-red-50"><Trash2 aria-hidden="true" size={15} /></button>
            </div>
          </li>
        ))}</ul> : <div className="border-t border-line p-3 sm:p-4"><EmptyStatePanel icon={CalendarDays} title="Start your work log." description="Add a day or night shift and Pace will keep your applied rates and pay together here." className="shadow-none" /></div>}
      </Card>
      {dialogOpen && <ShiftDialog key={editingShift?.id ?? "new-shift"} shift={editingShift} onClose={() => setDialogOpen(false)} onSave={saveShift} />}
    </div>
  );
}
