export const PAY_RATE_CHANGE_WARNING = "Previously saved shifts retain their original saved rates. New rates apply to shifts entered on or after the effective date. Historical payroll records will not change automatically; recalculating saved shifts is a separate, explicit operation.";

export async function savePayRateEntryAfterConfirmation(entry, { confirm, saveEntry }) {
  const approved = await confirm({
    title: "Confirm payroll rate change",
    message: PAY_RATE_CHANGE_WARNING,
    confirmLabel: "Save new rates",
  });
  if (!approved) return { saved: false, cancelled: true };
  return { saved: await saveEntry(entry), cancelled: false };
}
