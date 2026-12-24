// The money rules, all in one place.
//   ensureBills  makes the rent, fixed charges, late fees and repeating expenses that are due by now
//   settle       spreads a lease's confirmed payments over its charges and stores the balance
import Account from '../models/Account.js';
import Charge from '../models/Charge.js';
import Expense from '../models/Expense.js';
import Lease from '../models/Lease.js';
import Payment from '../models/Payment.js';
import { money } from './http.js';
import { addDays, addMonths, daysIn, today } from './time.js';

const pad = (n) => String(n).padStart(2, '0');
export const monthName = (period, style = 'long') =>
  new Intl.DateTimeFormat('en-GB', { month: style, year: 'numeric', timeZone: 'UTC' }).format(new Date(`${period}-01T00:00:00Z`));

export const rentFor = (lease, period) => (lease.nextRent?.from && period >= lease.nextRent.from ? lease.nextRent.amount : lease.rent);

// The charges one lease creates for one month.
export function monthCharges(lease, period) {
  const total = daysIn(period);
  const startDay = lease.start.slice(0, 7) === period ? Number(lease.start.slice(8)) : 1;
  const lived = total - startDay + 1;
  const part = lease.prorate && startDay > 1;
  const share = (amount) => (part ? Math.round((amount * lived) / total) : amount);
  const due = `${period}-${pad(lease.dueDay)}`;
  const base = {
    account: lease.account, lease: lease._id, tenant: lease.tenant, unit: lease.unit, property: lease.property, period,
    dueDate: due < lease.start ? lease.start : due, paid: 0, open: true, void: false,
  };
  const suffix = part ? ` (${lived} of ${total} days)` : '';
  const list = [{ ...base, kind: 'rent', label: `Rent${suffix}`, amount: share(rentFor(lease, period)), key: `rent:${lease._id}:${period}` }];
  lease.extras.forEach((x, i) => list.push({ ...base, kind: 'service', label: `${x.label}${suffix}`, amount: share(x.amount), key: `extra:${lease._id}:${period}:${i}` }));
  return list.filter((c) => c.amount > 0);
}

// An upsert on the unique key, so running this twice, or on two servers, makes nothing twice.
async function makeOnce(Model, docs) {
  if (!docs.length) return 0;
  const ops = docs.map(({ key, ...rest }) => ({ updateOne: { filter: { key }, update: { $setOnInsert: rest }, upsert: true } }));
  try {
    return (await Model.bulkWrite(ops, { ordered: false })).upsertedCount;
  } catch (err) {
    if (err.code !== 11000) throw err; // another request made the same one a moment ago
    return docs.length;
  }
}

export async function billLease(lease, now) {
  const last = now.slice(0, 7);
  const docs = [];
  let p = lease.billedThrough ? addMonths(lease.billedThrough, 1) : lease.billFrom;
  if (p > last) return;
  for (; p <= last; p = addMonths(p, 1)) docs.push(...monthCharges(lease, p));
  await makeOnce(Charge, docs);
  const set = { billedThrough: last };
  const update = { $set: set };
  if (lease.nextRent?.from && lease.nextRent.from <= last) {
    set.rent = lease.nextRent.amount;
    update.$unset = { nextRent: 1 };
  }
  await Lease.updateOne({ _id: lease._id }, update);
  await settle(lease._id);
}

async function lateFees(account, now) {
  const { on, amount, graceDays, since } = account.lateFee || {};
  if (!on || !(amount > 0)) return;
  const late = await Charge.find({ account: account._id, kind: 'rent', open: true, void: false, dueDate: { $gte: since || now, $lt: addDays(now, -graceDays) } }).lean();
  if (!late.length) return;
  const known = new Set((await Charge.find({ key: { $in: late.map((c) => `late:${c._id}`) } }).select('key').lean()).map((c) => c.key));
  const live = new Set((await Lease.find({ _id: { $in: late.map((c) => c.lease) }, status: 'active' }).select('_id').lean()).map((l) => String(l._id)));
  const fresh = late.filter((c) => !known.has(`late:${c._id}`) && live.has(String(c.lease)));
  await makeOnce(Charge, fresh.map((c) => ({
    account: c.account, lease: c.lease, tenant: c.tenant, unit: c.unit, property: c.property, kind: 'late', label: `Late fee for ${monthName(c.period)}`,
    period: now.slice(0, 7), dueDate: now, amount, paid: 0, open: true, void: false, key: `late:${c._id}`,
  })));
  for (const id of new Set(fresh.map((c) => String(c.lease)))) await settle(id);
}

async function repeatExpenses(account, now) {
  const last = now.slice(0, 7);
  for (const e of await Expense.find({ account: account._id, repeat: true, date: { $lt: `${last}-01` } }).lean()) {
    const series = e.series || e._id;
    const docs = [];
    for (let p = addMonths(e.date.slice(0, 7), 1); p <= last; p = addMonths(p, 1)) {
      docs.push({
        account: e.account, property: e.property, kind: e.kind, title: e.title, amount: e.amount, vendor: e.vendor, note: e.note, series, day: e.day,
        date: `${p}-${pad(Math.min(e.day || Number(e.date.slice(8)), daysIn(p)))}`, repeat: p === last, key: `repeat:${series}:${p}`,
      });
    }
    await makeOnce(Expense, docs.map((d) => Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined))));
    await Expense.updateOne({ _id: e._id }, { repeat: false, series });
  }
}

const checked = new Map(); // account id -> the day it was last brought up to date
export const recheck = (account) => checked.delete(String(account._id));

export async function ensureBills(account) {
  const now = today(account.timezone);
  const id = String(account._id);
  if (checked.get(id) === now) return;
  const last = now.slice(0, 7);
  const leases = await Lease.find({ account: account._id, status: 'active', billFrom: { $lte: last }, $or: [{ billedThrough: { $exists: false } }, { billedThrough: { $lt: last } }] });
  for (const lease of leases) await billLease(lease, now);
  await lateFees(account, now);
  await repeatExpenses(account, now);
  checked.set(id, now);
}

// Payments go to the charge they were made for, then to the oldest one. What is left is credit
// for the next bill. Pure, so it always gives the same answer for the same records.
export function spread(charges, payments) {
  const owed = charges.map((c) => ({ id: String(c._id), label: c.label, period: c.period, left: c.amount, paid: 0 }));
  const byId = new Map(owed.map((o) => [o.id, o]));
  const done = payments.map((p) => ({ id: String(p._id), left: p.amount, charge: p.charge && String(p.charge), applied: [] }));
  const give = (pay, to) => {
    const amount = money(Math.min(pay.left, to.left));
    if (amount <= 0) return;
    pay.left = money(pay.left - amount);
    to.left = money(to.left - amount);
    to.paid = money(to.paid + amount);
    pay.applied.push({ charge: to.id, label: to.label, period: to.period, amount });
  };
  for (const pay of done) if (byId.has(pay.charge)) give(pay, byId.get(pay.charge));
  for (const pay of done) for (const to of owed) { if (pay.left <= 0) break; give(pay, to); }
  return { owed, payments: done, balance: money(owed.reduce((n, o) => n + o.left, 0)), credit: money(done.reduce((n, p) => n + p.left, 0)) };
}

// Any change to a lease's charges or payments raises `rev`. If it moved while we were working,
// someone else changed the books, so work it out again from the newest records.
export async function settle(leaseId) {
  let { rev } = await Lease.findByIdAndUpdate(leaseId, { $inc: { rev: 1 } }, { returnDocument: 'after' }).lean();
  for (let tries = 0; tries < 20; tries += 1) {
    const [charges, payments] = await Promise.all([
      Charge.find({ lease: leaseId, void: false }).sort({ dueDate: 1, createdAt: 1, _id: 1 }).lean(),
      Payment.find({ lease: leaseId, status: 'confirmed' }).sort({ date: 1, createdAt: 1, _id: 1 }).lean(),
    ]);
    const result = spread(charges, payments);
    const chargeOps = result.owed.flatMap((o, i) => (charges[i].paid === o.paid && charges[i].open === o.left > 0 ? [] : [{ updateOne: { filter: { _id: charges[i]._id }, update: { $set: { paid: o.paid, open: o.left > 0 } } } }]));
    const payOps = result.payments.flatMap((p, i) => {
      const before = JSON.stringify(payments[i].applied.map((a) => [String(a.charge), a.label, a.amount]));
      return before === JSON.stringify(p.applied.map((a) => [a.charge, a.label, a.amount])) ? [] : [{ updateOne: { filter: { _id: payments[i]._id }, update: { $set: { applied: p.applied } } } }];
    });
    if (chargeOps.length) await Charge.bulkWrite(chargeOps);
    if (payOps.length) await Payment.bulkWrite(payOps);
    const saved = await Lease.findOneAndUpdate({ _id: leaseId, rev }, { balance: result.balance, credit: result.credit });
    if (saved) return { balance: result.balance, credit: result.credit };
    ({ rev } = await Lease.findById(leaseId).select('rev').lean());
  }
  throw new Error(`Lease ${leaseId} kept changing while its balance was worked out`);
}

export const stateOf = (charge, now) => (!charge.open ? 'paid' : charge.dueDate < now ? 'overdue' : charge.paid > 0 ? 'partial' : 'due');
export const left = (charge) => money(charge.amount - charge.paid);
export const sum = (list, pick) => money(list.reduce((n, x) => n + (pick(x) || 0), 0));

export async function nextNumber(accountId, field) {
  const account = await Account.findByIdAndUpdate(accountId, { $inc: { [field]: 1 } }, { returnDocument: 'after' }).select(field).lean();
  return account[field];
}
