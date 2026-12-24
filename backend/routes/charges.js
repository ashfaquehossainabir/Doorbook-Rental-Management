import { Router } from 'express';
import Charge, { KINDS } from '../models/Charge.js';
import Lease from '../models/Lease.js';
import Property from '../models/Property.js';
import Account from '../models/Account.js';
import Repair from '../models/Repair.js';
import { bad, conflict, isId, money, needId, needText, number, text } from '../utils/http.js';
import { own, PLACE, WHO } from '../utils/scope.js';
import { monthName, settle } from '../utils/billing.js';
import { isPeriod, needDate, needPeriod, today } from '../utils/time.js';

const router = Router();
const METERED = ['electricity', 'gas', 'water'];
const billKind = (value) => {
  if (!KINDS.includes(value) || value === 'rent' || value === 'late') throw bad('Choose a bill type.');
  return value;
};
export const LABELS = { rent: 'Rent', electricity: 'Electricity', gas: 'Gas', water: 'Water', internet: 'Internet', service: 'Service charge', repair: 'Repair', late: 'Late fee', other: 'Other' };

// ?period=2026-01 for one month, or ?open=1 for everything unpaid
router.get('/', async (req, res) => {
  const filter = { account: req.account._id, void: false };
  if (isPeriod(req.query.period)) filter.period = req.query.period;
  else filter.open = true;
  if (req.query.group === 'rent') filter.kind = 'rent';
  if (req.query.group === 'bills') filter.kind = { $ne: 'rent' };
  if (isId(req.query.property)) filter.property = req.query.property;
  res.json(await Charge.find(filter).sort({ dueDate: 1, createdAt: 1 }).populate(PLACE).populate(WHO).lean());
});

// Everything needed to bill a whole property at once: who lives there, the last
// meter reading of each home, and what is already billed for that month.
router.get('/sheet', async (req, res) => {
  const property = await own(Property, req, req.query.property, 'property');
  const kind = billKind(req.query.kind);
  const period = needPeriod(req.query.period);
  const [leases, billed, readings] = await Promise.all([
    Lease.find({ property: property._id, status: 'active', start: { $lte: `${period}-31` } }).populate(PLACE).populate(WHO).lean(),
    Charge.find({ property: property._id, kind, period, void: false, key: { $exists: false } }).select('lease amount').lean(),
    Charge.aggregate([
      { $match: { property: property._id, kind, void: false, period: { $lte: period }, 'meter.current': { $exists: true } } },
      { $sort: { period: -1, createdAt: -1 } }, // the newest one, not the highest: a new meter starts again from 0,
      { $group: { _id: '$unit', current: { $first: '$meter.current' } } },
    ]),
  ]);
  const done = new Map(billed.map((c) => [String(c.lease), c.amount]));
  const last = new Map(readings.map((r) => [String(r._id), r.current]));
  res.json({
    rate: req.account.rates.get(kind) || null,
    rows: leases
      .map((l) => ({ lease: l._id, unit: l.unit, tenant: l.tenant, prev: last.get(String(l.unit._id)) ?? null, billed: done.get(String(l._id)) ?? null }))
      .sort((a, b) => a.unit.floor - b.unit.floor || a.unit.label.localeCompare(b.unit.label, 'en', { numeric: true })),
  });
});

const base = (lease) => ({ account: lease.account, lease: lease._id, tenant: lease.tenant, unit: lease.unit, property: lease.property });

router.post('/', async (req, res) => {
  const { body } = req;
  const lease = await own(Lease, req, body.lease, 'lease');
  const kind = billKind(body.kind);
  const charge = await Charge.create({
    ...base(lease), kind, label: text(body.label, 80) || LABELS[kind], note: text(body.note, 300),
    amount: money(number(body.amount, 'Amount', { min: 0.01 })),
    period: needPeriod(body.period || today(req.account.timezone).slice(0, 7)),
    dueDate: needDate(body.dueDate, 'due date'),
  });
  await settle(lease._id);
  res.status(201).json(charge);
});

router.post('/bulk', async (req, res) => {
  const { body } = req;
  const property = await own(Property, req, body.property, 'property');
  const kind = billKind(body.kind);
  const period = needPeriod(body.period);
  const dueDate = needDate(body.dueDate, 'due date');
  const label = text(body.label, 80) || LABELS[kind];
  const rows = Array.isArray(body.rows) ? body.rows : [];
  if (!rows.length) throw bad('Enter an amount or a reading for at least one home.');
  if (rows.length > 300) throw bad('Bill up to 300 homes at once.');
  const rate = body.metered ? number(body.rate, 'Price per unit', { min: 0.0001, max: 100000 }) : null;
  if (body.metered && !METERED.includes(kind)) throw bad('Only electricity, gas and water have meters.');
  const ids = rows.map((r) => String(needId(r?.lease, 'home')));
  if (new Set(ids).size !== ids.length) throw bad('One home is on the list twice.');
  const leases = new Map((await Lease.find({ _id: { $in: ids }, property: property._id, account: req.account._id, status: 'active' }).populate('unit', 'label')).map((l) => [String(l._id), l]));

  const docs = rows.map((r) => {
    const lease = leases.get(r.lease);
    if (!lease) throw conflict('Someone on this list has moved out. Close this and start again.');
    const home = lease.unit.label;
    const doc = { ...base(lease), unit: lease.unit._id, kind, label, period, dueDate };
    if (rate === null) return { ...doc, amount: money(number(r.amount, `The amount for ${home}`, { min: 0.01 })) };
    const prev = number(r.prev, `The last reading for ${home}`, { max: 1e9 });
    const current = number(r.current, `The new reading for ${home}`, { max: 1e9 });
    if (current < prev) throw bad(`The new reading for ${home} is lower than the last one.`);
    return { ...doc, amount: money((current - prev) * rate), meter: { prev, current, rate } };
  }).filter((d) => d.amount > 0 || d.meter);
  if (await Charge.exists({ lease: { $in: ids }, kind, period, void: false, key: { $exists: false } })) throw conflict(`Some of these homes already have a ${LABELS[kind].toLowerCase()} bill for ${monthName(period)}.`);
  await Charge.insertMany(docs);
  if (rate !== null) await Account.updateOne({ _id: req.account._id }, { [`rates.${kind}`]: rate });
  for (const id of ids) await settle(id);
  res.status(201).json({ made: docs.length });
});

router.patch('/:id', async (req, res) => {
  const charge = await own(Charge, req, req.params.id, 'bill', { void: false });
  const { body } = req;
  if ('label' in body) charge.label = needText(body.label, 'Name', 80);
  if ('amount' in body) {
    const amount = money(number(body.amount, 'Amount', { min: charge.amount === 0 ? 0 : 0.01 })); // a meter that did not move makes a bill of 0
    if (amount !== charge.amount) {
      // The price no longer explains the amount, but the next bill still starts from this reading.
      if (charge.meter) charge.meter = { prev: charge.meter.prev, current: charge.meter.current };
      if (charge.repair) await Repair.updateOne({ _id: charge.repair }, { cost: amount });
    }
    charge.amount = amount;
  }
  if ('dueDate' in body) charge.dueDate = needDate(body.dueDate, 'due date');
  if ('note' in body) charge.note = text(body.note, 300);
  await charge.save();
  await settle(charge.lease);
  res.json(await Charge.findById(charge._id));
});

router.delete('/:id', async (req, res) => {
  const charge = await own(Charge, req, req.params.id, 'bill', { void: false });
  Object.assign(charge, { void: true, open: false });
  await charge.save();
  if (charge.repair) await Repair.updateOne({ _id: charge.repair }, { $unset: { cost: 1, paidBy: 1 } });
  await settle(charge.lease);
  res.json({ ok: true });
});

export default router;
