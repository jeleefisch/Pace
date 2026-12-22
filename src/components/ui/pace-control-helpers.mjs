const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseDateKey(value) {
  if (typeof value !== "string") return null;
  const match = datePattern.exec(value);
  if (!match) return null;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(0);
  date.setHours(12, 0, 0, 0);
  date.setFullYear(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

export function formatDateKey(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function shiftDateBy(date, days) {
  const next = new Date(0);
  next.setHours(12, 0, 0, 0);
  next.setFullYear(date.getFullYear(), date.getMonth(), date.getDate() + days);
  return next;
}

export function shiftDateMonth(date, months) {
  const next = new Date(0);
  next.setHours(12, 0, 0, 0);
  next.setFullYear(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(0);
  lastDay.setHours(12, 0, 0, 0);
  lastDay.setFullYear(date.getFullYear(), date.getMonth() + months + 1, 0);
  next.setDate(Math.min(date.getDate(), lastDay.getDate()));
  return next;
}

export function getCalendarGrid(year, month) {
  const first = new Date(0);
  first.setHours(12, 0, 0, 0);
  first.setFullYear(year, month, 1);
  const mondayOffset = (first.getDay() + 6) % 7;
  const start = shiftDateBy(first, -mondayOffset);
  return Array.from({ length: 42 }, (_, index) => formatDateKey(shiftDateBy(start, index)));
}

export function findTypeaheadOption(options, currentIndex, term, firstLetter = term) {
  if (!Array.isArray(options) || !options.length || !term) return -1;
  const normalizedTerm = term.toLocaleLowerCase();
  const normalizedLetter = firstLetter.toLocaleLowerCase();
  const start = ((currentIndex + 1) % options.length + options.length) % options.length;
  const ordered = options.map((_, index) => (index + start) % options.length);
  return ordered.find((index) => String(options[index]?.label ?? "").toLocaleLowerCase().startsWith(normalizedTerm))
    ?? ordered.find((index) => String(options[index]?.label ?? "").toLocaleLowerCase().startsWith(normalizedLetter))
    ?? -1;
}
