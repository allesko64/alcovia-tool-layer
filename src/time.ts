/**
 * Pure date helpers. Nothing here reads the system clock (see clock.ts).
 * All output times are IST (+05:30), even if the stored value was UTC (D3).
 */

const IST_OFFSET_MIN = 330;
const IST_OFFSET_MS = IST_OFFSET_MIN * 60_000;

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const LEGACY_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
/** Date + time + a REQUIRED zone ("Z" or "+hh:mm"). A time with no zone is ambiguous, so it is rejected. */
const DATE_TIME_WITH_ZONE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;

function isRealDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= daysInMonth;
}

const pad = (n: number, width = 2): string => String(n).padStart(width, "0");

/** Strict `YYYY-MM-DD`. Returns the same string if it is a real calendar date, else null. */
export function parseDateOnly(value: string): string | null {
  const m = DATE_ONLY.exec(value);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return isRealDate(year, month, day) ? value : null;
}

/**
 * Accepts `YYYY-MM-DD` or the legacy `DD/MM/YYYY` found in progress_logs.json
 * and returns ISO `YYYY-MM-DD`. Returns null if it is neither or not a real date.
 */
export function normalizeDateOnly(value: string): string | null {
  const trimmed = value.trim();
  const iso = parseDateOnly(trimmed);
  if (iso) return iso;
  const m = LEGACY_DATE.exec(trimmed);
  if (!m) return null;
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (!isRealDate(year, month, day)) return null;
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

/** Parses a date-time that carries a zone. Returns epoch milliseconds, or null if invalid / no zone. */
export function parseInstant(value: string): number | null {
  const m = DATE_TIME_WITH_ZONE.exec(value.trim());
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const [hour, minute, second] = [Number(m[4]), Number(m[5]), Number(m[6] ?? "0")];
  if (!isRealDate(year, month, day) || hour > 23 || minute > 59 || second > 59) return null;
  const zone = m[7] as string;
  if (zone !== "Z") {
    const zoneHour = Number(zone.slice(1, 3));
    const zoneMinute = Number(zone.slice(4, 6));
    if (zoneHour > 23 || zoneMinute > 59) return null;
  }
  const ms = Date.parse(value.trim());
  return Number.isNaN(ms) ? null : ms;
}

/** Formats an instant as `YYYY-MM-DDTHH:mm:ss+05:30`. */
export function toIst(epochMs: number): string {
  const shifted = new Date(epochMs + IST_OFFSET_MS);
  return (
    `${pad(shifted.getUTCFullYear(), 4)}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}` +
    `T${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}+05:30`
  );
}

/** The IST calendar month of an instant, as `YYYY-MM` (used for the monthly reschedule cap, D9). */
export function istMonth(epochMs: number): string {
  return toIst(epochMs).slice(0, 7);
}
