import { Router } from 'express';
import Property, { PROPERTY_TYPES } from '../models/Property.js';
import Unit from '../models/Unit.js';
import Lease from '../models/Lease.js';
import Expense from '../models/Expense.js';
import Notice from '../models/Notice.js';
import Repair from '../models/Repair.js';
import Payment from '../models/Payment.js';
import { bad, conflict, needText, number, text } from '../utils/http.js';
import { own, PLACE, WHO } from '../utils/scope.js';
import { board } from '../utils/board.js';
import { sum } from '../utils/billing.js';
import { addMonths, today } from '../utils/time.js';

const router = Router();
const MAX_UNITS = 200;
const sameLabel = (err) => (err.code === 11000 ? conflict('Another unit in this property already has that name.') : err);

function readProperty(body, p = {}) {
  if ('name' in body || !p._id) p.name = needText(body.name, 'Property name', 80);
  if ('type' in body) {
    if (!PROPERTY_TYPES.includes(body.type)) throw bad('Choose a property type.');
    p.type = body.type;
  }
  for (const key of ['address', 'area', 'caretaker', 'caretakerPhone']) if (key in body) p[key] = text(body[key], 200);
  if ('notes' in body) p.notes = text(body.notes, 2000);
  return p;
}
function readUnit(body, u = {}) {
  if ('label' in body || !u._id) u.label = needText(body.label, 'Unit name', 30);
  for (const [key, name, max, min = 0] of [['floor', 'Floor', 200, -5], ['beds', 'Bedrooms', 50], ['baths', 'Bathrooms', 50], ['size', 'Size', 1000000], ['rent', 'Rent', 100000000]]) {
    if (key in body) u[key] = number(body[key] || 0, name, { min, max });
  }
  if ('off' in body) u.off = Boolean(body.off);
  if ('notes' in body) u.notes = text(body.notes, 1000);
  return u;
}

router.get('/', async (req, res) => {
  const [list, units, repairs] = await Promise.all([
    Property.find({ account: req.account._id }).sort({ createdAt: 1 }).lean(),
    board(req),
    Repair.aggregate([{ $match: { account: req.account._id, status: { $in: ['new', 'scheduled', 'working'] } } }, { $group: { _id: '$property', n: { $sum: 1 } } }]),
  ]);
  const open = Object.fromEntries(repairs.map((r) => [r._id, r.n]));
  res.json(list.map((p) => ({ ...p, units: units.filter((u) => u.property.equals(p._id)), repairs: open[p._id] || 0 })));
});

// A new property can be made together with its units: floors x units on each floor.
router.post('/', async (req, res) => {
  const data = readProperty(req.body);
  const rows = Array.isArray(req.body.units) ? req.body.units : [];
  if (rows.length > MAX_UNITS) throw bad(`Add up to ${MAX_UNITS} units at once.`);
  const units = rows.map((u) => readUnit(u && typeof u === 'object' ? u : {}));
  if (new Set(units.map((u) => u.label.toLowerCase())).size !== units.length) throw bad('Two units have the same name.');
  const tint = (await Property.countDocuments({ account: req.account._id })) % 5;
  const property = await Property.create({ ...data, tint, account: req.account._id });
  try {
    if (units.length) await Unit.insertMany(units.map((u) => ({ ...u, property: property._id, account: req.account._id })));
  } catch (err) {
    await Unit.deleteMany({ property: property._id });
    await Property.deleteOne({ _id: property._id });
    throw sameLabel(err);
  }
  res.status(201).json(property);
});

router.get('/:id', async (req, res) => {
  const property = await own(Property, req, req.params.id, 'property');
  const filter = { property: property._id };
  const now = today(req.account.timezone);
  const from = `${addMonths(now.slice(0, 7), -11)}-01`;
  const [units, repairs, payments, expenses] = await Promise.all([
    board(req, filter),
    Repair.find({ account: req.account._id, ...filter }).select('-events').sort({ createdAt: -1 }).limit(30).populate(PLACE).populate(WHO).lean(),
    Payment.find({ ...filter, status: 'confirmed', date: { $gte: from } }).select('amount method').lean(),
    Expense.find({ ...filter, paidOn: { $gte: from } }).select('amount').lean(),
  ]);
  res.json({ property, units, repairs, year: { income: sum(payments, (p) => p.amount), costs: sum(expenses, (e) => e.amount) } });
});

router.patch('/:id', async (req, res) => {
  const property = await own(Property, req, req.params.id, 'property');
  readProperty(req.body, property);
  res.json(await property.save());
});

router.delete('/:id', async (req, res) => {
  const property = await own(Property, req, req.params.id, 'property');
  if (await Lease.exists({ property: property._id })) throw conflict('This property has tenant records, so it cannot be deleted.');
  if ((await Expense.exists({ property: property._id })) || (await Repair.exists({ property: property._id }))) throw conflict('Delete this property\'s repairs and expenses first.');
  await Promise.all([Unit.deleteMany({ property: property._id }), Notice.deleteMany({ property: property._id })]);
  await property.deleteOne();
  res.json({ ok: true });
});

router.post('/:id/units', async (req, res) => {
  const property = await own(Property, req, req.params.id, 'property');
  const unit = await Unit.create({ ...readUnit(req.body), property: property._id, account: req.account._id }).catch((err) => { throw sameLabel(err); });
  res.status(201).json(unit);
});
router.patch('/units/:id', async (req, res) => {
  const unit = await own(Unit, req, req.params.id, 'unit');
  readUnit(req.body, unit);
  if (unit.off && (await Lease.exists({ unit: unit._id, status: 'active' }))) throw conflict('Someone lives here. Move them out before taking the unit off the market.');
  res.json(await unit.save().catch((err) => { throw sameLabel(err); }));
});
router.delete('/units/:id', async (req, res) => {
  const unit = await own(Unit, req, req.params.id, 'unit');
  if (await Lease.exists({ unit: unit._id })) throw conflict('This unit has tenant records, so it cannot be deleted. Take it off the market instead.');
  if (await Repair.exists({ unit: unit._id })) throw conflict('Delete this unit\'s repairs first.');
  await unit.deleteOne();
  res.json({ ok: true });
});

export default router;
