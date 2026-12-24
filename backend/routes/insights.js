import { Router } from 'express';
import Charge from '../models/Charge.js';
import Expense from '../models/Expense.js';
import Lease from '../models/Lease.js';
import Payment from '../models/Payment.js';
import Property from '../models/Property.js';
import Repair from '../models/Repair.js';
import Tenant from '../models/Tenant.js';
import Unit from '../models/Unit.js';
import { board } from '../utils/board.js';
import { left, stateOf, sum } from '../utils/billing.js';
import { phoneRegex, searchRegex, text } from '../utils/http.js';
import { groupBy } from '../utils/group.js';
import { PLACE, WHO } from '../utils/scope.js';
import { addDays, addMonths, isPeriod, today } from '../utils/time.js';

const router = Router();
const OPEN = ['new', 'scheduled', 'working'];

router.get('/home', async (req, res) => {
  const account = req.account._id;
  const now = today(req.account.timezone);
  const period = now.slice(0, 7);
  const [properties, units, month, late, repairs, ending, payments, spent] = await Promise.all([
    Property.find({ account }).sort({ createdAt: 1 }).lean(),
    board(req),
    Charge.find({ account, void: false, period }).select('amount paid kind dueDate open').lean(),
    Charge.find({ account, void: false, open: true, dueDate: { $lt: now } }).sort({ dueDate: 1 }).populate(PLACE).populate(WHO).lean(),
    Repair.find({ account, status: { $in: OPEN } }).select('-events').sort({ urgent: -1, createdAt: -1 }).populate(PLACE).populate(WHO).lean(),
    Lease.find({ account, status: 'active', end: { $gte: '1', $lte: addDays(now, 60) } }).sort({ end: 1 }).populate(PLACE).populate(WHO).lean(),
    Payment.find({ account, status: 'confirmed', method: { $ne: 'deposit' } }).sort({ date: -1, createdAt: -1 }).limit(6).populate(PLACE).populate(WHO).lean(),
    Expense.find({ account, paidOn: { $gte: `${period}-01`, $lte: `${period}-31` } }).select('amount').lean(),
  ]);
  // One line for each tenant who is behind, however many bills it is made of.
  const behind = [...groupBy(late, (c) => String(c.lease)).values()]
    .map((list) => ({ lease: list[0].lease, tenant: list[0].tenant, unit: list[0].unit, property: list[0].property, amount: sum(list, left), since: list[0].dueDate, bills: list.length }))
    .sort((a, b) => b.amount - a.amount);
  res.json({
    today: now,
    month: { billed: sum(month, (c) => c.amount), collected: sum(month, (c) => c.paid), late: sum(month.filter((c) => stateOf(c, now) === 'overdue'), left), spent: sum(spent, (e) => e.amount) },
    properties: properties.map((p) => ({ ...p, units: units.filter((u) => u.property.equals(p._id)) })).filter((p) => p.units.length || properties.length < 6),
    behind, repairs, ending, payments,
    totals: { units: units.length, let: units.filter((u) => u.lease).length, owed: sum(late, left) },
  });
});

router.get('/alerts', async (req, res) => {
  const account = req.account._id;
  const now = today(req.account.timezone);
  const [claims, repairs, bills, ending] = await Promise.all([
    Payment.find({ account, status: 'pending' }).sort({ createdAt: 1 }).populate(PLACE).populate(WHO).lean(),
    Repair.find({ account, unseen: true }).select('-events').sort({ updatedAt: -1 }).populate(PLACE).populate(WHO).lean(),
    Expense.find({ account, paidOn: { $exists: false }, date: { $lte: addDays(now, 3) } }).sort({ date: 1 }).lean(),
    Lease.find({ account, status: 'active', end: { $gte: '1', $lte: addDays(now, 30) } }).sort({ end: 1 }).populate(PLACE).populate(WHO).lean(),
  ]);
  res.json({ claims, repairs, bills, ending, total: claims.length + repairs.length + bills.length + ending.length });
});

router.get('/search', async (req, res) => {
  const account = req.account._id;
  if (text(req.query.q).length < 2) return res.json({ tenants: [], units: [], properties: [] });
  const q = searchRegex(req.query.q);
  const [tenants, units, properties] = await Promise.all([
    Tenant.find({ account, $or: [{ name: q }, { phone: phoneRegex(req.query.q) }, { email: q }] }).select('name phone').limit(6).lean(),
    Unit.find({ account, label: q }).select('label property').populate('property', 'name').limit(6).lean(),
    Property.find({ account, $or: [{ name: q }, { area: q }, { address: q }] }).select('name area tint type').limit(4).lean(),
  ]);
  res.json({ tenants, units, properties });
});

// Twelve months ending with ?period. Income is money received, costs are bills paid.
router.get('/reports', async (req, res) => {
  const account = req.account._id;
  const now = today(req.account.timezone);
  const last = isPeriod(req.query.period) && req.query.period <= now.slice(0, 7) ? req.query.period : now.slice(0, 7);
  const months = Array.from({ length: 12 }, (_, i) => addMonths(last, i - 11));
  const range = { $gte: `${months[0]}-01`, $lte: `${last}-31` };
  const [payments, expenses, charges, open, properties, units] = await Promise.all([
    Payment.find({ account, status: 'confirmed', date: range }).select('amount date property').lean(),
    Expense.find({ account, paidOn: range }).select('amount paidOn property kind').lean(),
    Charge.find({ account, void: false, period: { $gte: months[0], $lte: last } }).select('amount paid period kind property').lean(),
    Charge.find({ account, void: false, open: true, dueDate: { $lt: now } }).select('amount paid dueDate').lean(),
    Property.find({ account }).sort({ createdAt: 1 }).select('name').lean(),
    board(req),
  ]);
  const income = groupBy(payments, (p) => p.date.slice(0, 7));
  const costs = groupBy(expenses, (e) => e.paidOn.slice(0, 7));
  const billed = groupBy(charges, (c) => c.period);
  const amount = (x) => x.amount;
  const ages = [['Up to 30 days', 30], ['31 to 60 days', 60], ['61 to 90 days', 90], ['Over 90 days', Infinity]];
  const age = (c) => Math.round((Date.parse(now) - Date.parse(c.dueDate)) / 864e5);
  const of = (list, id) => list.filter((x) => String(x.property || '') === String(id));
  res.json({
    months: months.map((m) => ({ period: m, income: sum(income.get(m) || [], amount), costs: sum(costs.get(m) || [], amount), billed: sum(billed.get(m) || [], amount), collected: sum(billed.get(m) || [], (c) => c.paid) })),
    kinds: [...groupBy(expenses, (e) => e.kind)].map(([kind, list]) => ({ kind, amount: sum(list, amount) })).sort((a, b) => b.amount - a.amount),
    ages: ages.map(([label, max], i) => ({ label, amount: sum(open.filter((c) => age(c) <= max && age(c) > (i ? ages[i - 1][1] : 0)), left) })),
    properties: properties.map((p) => {
      const homes = of(units, p._id);
      return { _id: p._id, name: p.name, units: homes.length, let: homes.filter((u) => u.lease).length, income: sum(of(payments, p._id), amount), costs: sum(of(expenses, p._id), amount), overdue: sum(homes, (u) => u.overdue) };
    }),
    general: sum(expenses.filter((e) => !e.property), amount), // costs that belong to no single property
  });
});

export default router;
