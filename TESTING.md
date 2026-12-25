# Pace testing checklist

This checklist separates automated repository checks from hands-on browser/device validation. Do not use a real user's only copy of financial data for destructive manual checks; use a disposable browser profile and a test backup.

## Automated checks

Run from the repository root:

- [x] `npm test` - 128 passed, 0 failed. Covers payroll math/rate history, shifts and Work Log, payday/pay periods, savings/Pondo ledgers, reducer/repository/storage validation, backup safety, CSV exports, financial insights, and PWA manifest/service-worker behavior.
- [x] `npm run lint` - completed with 0 errors and 5 warnings (generated Capacitor bundle and existing `PaceDate`/`PaceSelect` warnings).
- [x] `npm run build` - passed; Next.js generated the production static export in `out/`.
- [x] `git diff --check` - passed.

Automated coverage is not device validation. Unit tests do not prove actual browser restart persistence, device installation, real-world offline behavior, or Capacitor native behavior.

## Manual functional checklist

Use a disposable profile and representative test records. Confirm the result remains after a reload where applicable.

- [ ] Create a shift and verify it appears in the Dashboard and Work Log.
- [ ] Edit a shift; verify saved fields and payroll totals update without changing unrelated shifts.
- [ ] Delete a test shift and verify the intended shift alone is removed; check any available undo flow.
- [ ] Verify regular hours, overtime, night differential, and night differential overtime against the configured saved rates and an independently calculated example.
- [ ] Use Same as Yesterday and Repeat Last Shift; verify today's date is proposed, copied fields are editable, and saving does not overwrite an existing record.
- [ ] Record an actual payday amount; verify the payment, pay-period balance/status, Dashboard summary, and included shift statuses agree.
- [ ] Edit payroll rates after saving historical shifts; verify the warning is shown and cancel works. Save a new rate entry and verify historical shift values remain unchanged.
- [ ] Add and edit Pondo transactions; verify balance validation and displayed balance.
- [ ] Delete a Pondo transaction and use Undo; verify the original transaction (including ID/details) returns once and remains after reload.
- [ ] Archive an eligible savings goal, restore it from archived history, and verify its ID, balance, and transaction history remain intact.
- [ ] Delete/archive a savings goal and use the temporary Undo action; verify it is not duplicated.
- [ ] Export a full backup; verify a file is produced and its contents include expected test records. Import it into a disposable profile and verify records and relationships restore.
- [ ] Confirm the backup reminder appears for a new profile or when the last-successful-backup date is over 14 days old; complete a backup and verify its date updates only after success.
- [ ] Export Work Log CSV and Pondo CSV; inspect headers, dates, amounts, escaping, and the expected filtered/all-record scope.
- [ ] Open Financial Insights; navigate months and years and compare summaries with the corresponding saved records. Confirm sparse savings history is identified as insufficient for an estimate.
- [ ] Change paid/unpaid status from the Work Log controls and swipe reveal; confirm reveal requires a tap, only the selected row changes, a second row closes the first, vertical scrolling does not trigger an action, and payment-protected shifts remain protected.

## Manual PWA, persistence, and responsive checklist

These steps require an actual supported browser/device and HTTPS (localhost is acceptable for local browser testing). Record browser, OS, build/version, and outcome when performed.

- [ ] Open Pace online and let the application shell load fully; install it using the browser's install option where offered.
- [ ] On iPhone/iPad, open Pace in Safari and use Share, then Add to Home Screen; verify the icon/name and standalone launch.
- [ ] Create a disposable local record, reload, close/reopen the browser or installed app, and confirm the record persists.
- [ ] After a successful online load, enable airplane mode/offline mode and reopen a previously visited route; confirm cached Pace works and local records remain available.
- [ ] Navigate to a route not available offline and confirm the offline fallback is understandable; reconnect and confirm navigation recovers.
- [ ] Publish/serve a newer test build in a controlled environment, observe the update-ready notice, apply it, and verify the updated app opens with local data intact.
- [ ] In browser devtools, confirm the service worker is registered only for production web use, and that changing its cache does not clear or replace application local storage.
- [ ] Check key Dashboard, Work Log, Pondo, Pay Periods, Savings, Insights, and Settings interactions at narrow mobile and desktop viewport sizes.
- [ ] If validating Android, build/sync with Capacitor, install on a test device, and check navigation, local storage, backup/share behavior, and update behavior independently from browser PWA behavior.

## Manual results

No manual browser/device item should be marked complete based only on unit tests or `npm run build`. Fill in after hands-on verification:

- Device/browser and OS:
- Build/commit tested:
- Date:
- Passed items / notes:
- Failed items / issue references:
