import { money, whatsapp } from './format';

// The landlord's own reminder wording with the details filled in.
export function reminder({ tenant, unit, property, amount }, account) {
  const values = { name: tenant.name, amount: money(amount, account.currency), unit: unit.label, property: property.name, landlord: account.name };
  const words = account.reminder.replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all);
  return whatsapp(tenant.phone, words, account);
}
export const inviteLink = (token) => `${location.origin}/join/${token}`;

export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false; // blocked by the browser: the text stays on screen to copy by hand
  }
}
