// Dates are plain strings ("2026-01-31") and months are periods ("2026-01"), both
// in the landlord's own time zone. A due date never moves with the server's clock.
import { bad } from './http.js';

export const isDate = (value) =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;

export function needDate(value, label = 'date') {
  if (!isDate(value) || value < '1990-01-01' || value > '2100-12-31') throw bad(`Choose a valid ${label}.`);
  return value;
}
export const isPeriod = (value) => typeof value === 'string' && /^(19|20)\d{2}-(0[1-9]|1[0-2])$/.test(value);
export function needPeriod(value) {
  if (!isPeriod(value)) throw bad('Choose a valid month.');
  return value;
}

export function isTimezone(tz) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return Boolean(tz);
  } catch {
    return false;
  }
}
export const today = (tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());

export function addDays(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function addMonths(period, n) {
  const [y, m] = period.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}
export const daysIn = (period) => Number(addDays(`${addMonths(period, 1)}-01`, -1).slice(8));
