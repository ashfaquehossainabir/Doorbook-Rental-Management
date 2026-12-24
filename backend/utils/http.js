export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const bad = (message) => new HttpError(400, message);
export const denied = (message = 'You do not have access to this.') => new HttpError(403, message);
export const missing = (what) => new HttpError(404, `${what} not found.`);
export const conflict = (message) => new HttpError(409, message);

// Request values are turned into plain strings and numbers before they reach a
// query, so an object such as {"$ne": ""} can never act as a query operator.
export const text = (value, max = 200) =>
  (typeof value === 'string' || typeof value === 'number' ? String(value) : '').trim().slice(0, max);

export function needText(value, label, max = 200) {
  const v = text(value, max);
  if (!v) throw bad(`${label} is required.`);
  return v;
}

export function number(value, label, { min = 0, max = 100000000 } = {}) {
  const n = value === '' || value === null || value === undefined ? NaN : Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw bad(`${label} must be a number from ${min} to ${max}.`);
  return n;
}

// Reads ?page= and ?limit= and keeps them inside sensible whole numbers.
export function paging(query, max = 2000) {
  const whole = (value, fallback) => (Number.isFinite(Number(value)) && Number(value) >= 1 ? Math.floor(Number(value)) : fallback);
  return { page: whole(query.page, 1), limit: Math.min(whole(query.limit, 20), max) };
}

export const money = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function needEmail(value) {
  const email = text(value, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Enter a valid email address.');
  return email;
}

export function needPassword(value) {
  if (typeof value !== 'string' || value.length < 8) throw bad('Use at least 8 characters for the password.');
  if (Buffer.byteLength(value) > 72) throw bad('That password is too long. Use 72 characters or fewer.');
  return value;
}

export const isId = (value) => typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);

export function needId(value, label) {
  if (!isId(value)) throw bad(`Choose a valid ${label}.`);
  return value;
}

export const searchRegex = (value) => new RegExp(text(value, 80).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

// Finds a phone number however it was typed: 01711000000, 01711-000000 and +880 1711 000000 all match.
export function phoneRegex(value) {
  const q = text(value, 40);
  const digits = q.replace(/\D/g, '').slice(-10);
  return digits.length > 2 && /^[\d\s()+.-]+$/.test(q) ? new RegExp(digits.split('').join('\\D*')) : searchRegex(value);
}
