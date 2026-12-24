import { Router } from 'express';
import Lease from '../models/Lease.js';
import Unit from '../models/Unit.js';
import Charge from '../models/Charge.js';
import Payment from '../models/Payment.js';
import { bad, conflict, money, needText, number, text } from '../utils/http.js';
import { own } from '../utils/scope.js';
import { billLease, nextNumber, rentFor, settle, sum } from '../utils/billing.js';
import { addMonths, daysIn, needDate, needPeriod, today } from '../utils/time.js';

const router = Router();

function readLines(value, label, max = 10) {
  if (!Array.isArray(value)) throw bad(`Check the ${label}.`);
  if (value.length > max) throw bad(`Add up to ${max} ${label}.`);
  return value.map((x) => ({ label: needText(x?.label, 'A name for each line', 60), amount: money(number(x?.amount, 'Each amount', { min: 0.01 })) }));
}

export async function readLease(req, body) {
  const unit = await own(Unit, req, body.unit, 'unit');
  if (unit.off) throw conflict('This unit is off the market. Put it back on the market first.');
  if (await Lease.exists({ unit: unit._id, status: 'active' })) throw conflict('Someone already lives in this unit. Move them out first.');
  const start = needDate(body.start, 'move-in date');
  const month = start.slice(0, 7);
  const end = body.end ? needDate(body.end, 'end date') : undefined;
  if (end && end <= start) throw bad('The end date must be after the move-in date.');
  const billFrom = body.billFrom ? needPeriod(body.billFrom) : month;
  if (billFrom < month) throw bad('Billing cannot start before the move-in month.');
  if (billFrom < addMonths(today(req.account.timezone).slice(0, 7), -60)) throw bad('Start billing within the last five years.');
  return {
    unit: unit._id, property: unit.property, start, end, billFrom,
    rent: money(number(body.rent, 'Rent', { min: 1 })),
    dueDay: Math.round(number(body.dueDay ?? req.account.dueDay, 'Due day', { min: 1, max: 28 })),
    deposit: money(number(body.deposit || 0, 'Deposit')),
    prorate: body.prorate !== false,
    extras: body.extras ? readLines(body.extras, 'monthly charges') : [],
  };
}

export async function moveIn(req, tenant, terms) {
  let lease;
  try {
    lease = await Lease.create({ ...terms, tenant: tenant._id, account: req.account._id });
  } catch (err) {
    if (err.code !== 11000) throw err;
    throw conflict(err.keyPattern?.tenant ? `${tenant.name} already has a home here. Move them out first.` : 'Someone already lives in this unit. Move them out first.');
  }
  await billLease(lease, today(req.account.timezone));
  return lease;
}

router.patch('/:id', async (req, res) => {
  const lease = await own(Lease, req, req.params.id, 'lease');
  if (lease.status !== 'active') throw conflict('This lease has ended.');
  const { body } = req;
  const month = today(req.account.timezone).slice(0, 7);
  if ('end' in body) {
    lease.end = body.end ? needDate(body.end, 'end date') : undefined;
    if (lease.end && lease.end <= lease.start) throw bad('The end date must be after the move-in date.');
  }
  if ('dueDay' in body) lease.dueDay = Math.round(number(body.dueDay, 'Due day', { min: 1, max: 28 }));
  if ('deposit' in body) lease.deposit = money(number(body.deposit || 0, 'Deposit'));
  if ('extras' in body) lease.extras = readLines(body.extras, 'monthly charges');
  let now = false;
  const oldRent = rentFor(lease, month);
  if ('rent' in body) {
    const rent = money(number(body.rent, 'Rent', { min: 1 }));
    const from = body.rentFrom ? needPeriod(body.rentFrom) : month;
    if (from < month || from > addMonths(month, 24)) throw bad('A new rent can start this month or up to two years ahead.');
    if (from === month) {
      now = rent !== lease.rent;
      lease.rent = rent;
      lease.nextRent = undefined;
    } else lease.nextRent = rent === lease.rent ? undefined : { amount: rent, from };
  }
  await lease.save();
  if (now) {
    // This month's rent follows, unless it was worked out by the day or changed by hand.
    await Charge.updateOne({ key: `rent:${lease._id}:${month}`, label: 'Rent', amount: oldRent, void: false }, { amount: rentFor(lease, month) });
    await settle(lease._id);
  }
  res.json(lease);
});

// Ends the lease and settles the deposit: unpaid bills first, then other deductions, the rest goes back.
router.post('/:id/move-out', async (req, res) => {
  const lease = await own(Lease, req, req.params.id, 'lease');
  const now = today(req.account.timezone);
  const cancelled = lease.start > now; // they never moved in, so nothing is owed for the stay
  const date = cancelled ? now : needDate(req.body.date, 'move-out date');
  if (date > now) throw bad('Record the move-out on the day it happens. Until then, set the lease end date.');
  if (!cancelled && date < lease.start) throw bad('The move-out date is before the move-in date.');
  const deductions = req.body.deductions ? readLines(req.body.deductions, 'deductions', 20) : [];
  const taken = sum(deductions, (d) => d.amount);
  if (taken > lease.deposit) throw bad('The deductions are more than the deposit.');
  const ended = await Lease.updateOne({ _id: lease._id, status: 'active' }, { status: 'ended', endedOn: date, $unset: { nextRent: 1 } });
  if (!ended.modifiedCount) throw conflict('This tenant has already moved out.');

  const period = date.slice(0, 7);
  await Charge.updateMany({ lease: lease._id, kind: { $in: ['rent', 'service'] }, key: { $exists: true }, ...(!cancelled && { period: { $gt: period } }) }, { void: true, open: false });
  if (req.body.prorateLast && !cancelled) {
    const days = daysIn(period);
    const first = lease.start.slice(0, 7) === period ? Number(lease.start.slice(8)) : 1;
    const lived = Number(date.slice(8)) - first + 1;
    // Work from what was billed, not from the lease: its terms may have changed since. A first
    // month already cut to size covers fewer days, so it is not cut twice.
    for (const c of await Charge.find({ lease: lease._id, kind: { $in: ['rent', 'service'] }, key: { $exists: true }, period, void: false }).lean()) {
      const part = c.label.match(/ \((\d+) of \d+ days\)$/);
      const label = part ? c.label.slice(0, part.index) : c.label;
      await Charge.updateOne({ _id: c._id }, { amount: Math.round((c.amount * lived) / (part ? Number(part[1]) : days)), label: `${label} (${lived} of ${days} days)` });
    }
  }
  let { balance, credit } = await settle(lease._id);
  const cover = req.body.coverUnpaid === false ? 0 : money(Math.min(balance, lease.deposit - taken));
  if (cover > 0) {
    await Payment.create({
      account: lease.account, lease: lease._id, tenant: lease.tenant, unit: lease.unit, property: lease.property,
      amount: cover, date, method: 'deposit', note: 'Taken from the deposit at move-out', receiptNo: await nextNumber(req.account._id, 'receiptSeq'),
    });
    ({ balance, credit } = await settle(lease._id));
  }
  // Rent paid ahead goes back too: there is no next bill to use it on.
  const settlement = { unpaid: cover, deductions, credit, refund: money(lease.deposit - taken - cover + credit), note: text(req.body.note, 500) };
  res.json(await Lease.findByIdAndUpdate(lease._id, { settlement }, { returnDocument: 'after' }));
});

export default router;
