// Dates travel as "YYYY-MM-DD" and months as "YYYY-MM", both in the
// landlord's own time zone, so everything here formats them without shifting.
const at = (date) => new Date(`${date}T00:00:00Z`);

export function day(date, style = 'medium') {
  if (!date) return '';
  const styles = {
    short: { day: 'numeric', month: 'short' },
    medium: { day: 'numeric', month: 'short', year: 'numeric' },
    weekday: { weekday: 'short', day: 'numeric', month: 'short' },
    long: { weekday: 'long', day: 'numeric', month: 'long' },
    month: { month: 'long', year: 'numeric' },
    mon: { month: 'short' },
    monthOnly: { month: 'long' },
  };
  return new Intl.DateTimeFormat('en-GB', { ...styles[style], timeZone: 'UTC' }).format(at(date));
}
export function addDays(date, n) {
  const d = at(date);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function addMonths(period, n) {
  const [y, m] = period.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}
export const daysIn = (period) => Number(addDays(`${addMonths(period, 1)}-01`, -1).slice(8));
export const monthOf = (period, style = 'month') => day(`${period}-01`, style);
export const todayIn = (tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());

// The day a moment fell on, as seen from the landlord's time zone.
export const dayIn = (moment, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(moment));
export function relativeDay(date, today) {
  if (date === today) return 'Today';
  if (date === addDays(today, 1)) return 'Tomorrow';
  if (date === addDays(today, -1)) return 'Yesterday';
  return day(date, date.slice(0, 4) === today.slice(0, 4) ? 'weekday' : 'medium');
}
// The same inside a sentence: "visit tomorrow", but "visit Sat 26 Dec".
export const dayWords = (date, today) => relativeDay(date, today).replace(/^(Today|Tomorrow|Yesterday)$/, (w) => w.toLowerCase());
const symbolOf = (currency) =>
  new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency').value;
const usesLakh = (currency) => ['BDT', 'INR'].includes(currency);
export function money(amount, currency = 'BDT') {
  return new Intl.NumberFormat(usesLakh(currency) ? 'en-IN' : 'en', {
    style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: Number.isInteger(amount || 0) ? 0 : 2, maximumFractionDigits: 2,
  }).format(amount || 0);
}
// Short prices the way people say them: 3.2 crore and 85 lakh in taka and rupees, 3.2M elsewhere.
export function short(amount, currency = 'BDT') {
  const n = amount || 0;
  if (!usesLakh(currency)) return new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol', notation: 'compact', maximumFractionDigits: n < 1000 ? 0 : 2 }).format(n);
  const trim = (v) => String(Math.round(v * 100) / 100);
  if (n >= 9995000) return `${symbolOf(currency)}${trim(n / 1e7)} crore`;
  if (n >= 100000) return `${symbolOf(currency)}${trim(n / 1e5)} lakh`;
  return money(Math.round(n), currency);
}
// Rent paid ahead that is still kept. What went back at move-out is no longer credit.
export const creditOf = (lease) => Math.max(round((lease?.credit || 0) - (lease?.settlement?.credit || 0)), 0);
export const round = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const sum = (list, pick) => round(list.reduce((n, x) => n + (pick(x) || 0), 0));
export function groupBy(list, key) {
  const groups = new Map();
  for (const x of list) groups.set(key(x), [...(groups.get(key(x)) || []), x]);
  return groups;
}
export const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
export const initials = (name = '') => {
  const words = name.replace(/^(dr|mr|mrs|ms|prof)\.?\s+/i, '').split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] || '') + (words.length > 1 ? words.at(-1)[0] : '')).toUpperCase();
};
// wa.me needs the country code. Local Bangladeshi numbers (01...) get 88 in front.
export function whatsapp(phone = '', message = '', account) {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (!phone.trim().startsWith('+') && digits.startsWith('0') && account?.timezone === 'Asia/Dhaka') digits = `88${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function since(moment) {
  const min = Math.floor((Date.now() - new Date(moment)) / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  if (min < 1440) return `${Math.floor(min / 60)} hr ago`;
  const days = Math.floor(min / 1440);
  return days === 1 ? 'Yesterday' : days < 31 ? `${days} days ago` : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(moment));
}

export function downloadCsv(name, header, rows) {
  const cell = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t]/.test(s) && !/^[+-]?[\d\s.-]+$/.test(s)) s = `'${s}`; // stop spreadsheets running it as a formula
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = '\ufeff' + [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
