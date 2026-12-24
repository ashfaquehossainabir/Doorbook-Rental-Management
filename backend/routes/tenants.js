import crypto from 'node:crypto';
import { Router } from 'express';
import Tenant from '../models/Tenant.js';
import Lease from '../models/Lease.js';
import Charge from '../models/Charge.js';
import Payment from '../models/Payment.js';
import Repair from '../models/Repair.js';
import User from '../models/User.js';
import { conflict, needEmail, needText, number, phoneRegex, searchRegex, text } from '../utils/http.js';
import { own, PLACE } from '../utils/scope.js';
import { left, sum } from '../utils/billing.js';
import { today } from '../utils/time.js';
import { groupBy } from '../utils/group.js';
import { moveIn, readLease } from './leases.js';

const router = Router();

function readTenant(body, t = {}) {
  if ('name' in body || !t._id) t.name = needText(body.name, 'Tenant name', 80);
  if ('phone' in body || !t._id) t.phone = needText(body.phone, 'Phone number', 40);
  if ('email' in body) t.email = text(body.email) ? needEmail(body.email) : '';
  for (const key of ['idNumber', 'occupation', 'emergencyName', 'emergencyPhone']) if (key in body) t[key] = text(body[key], 120);
  if ('permanentAddress' in body) t.permanentAddress = text(body.permanentAddress, 300);
  if ('notes' in body) t.notes = text(body.notes, 2000);
  if ('people' in body) t.people = Math.round(number(body.people || 1, 'People living there', { min: 1, max: 100 }));
  return t;
}

router.get('/', async (req, res) => {
  const account = req.account._id;
  const now = today(req.account.timezone);
  const filter = { account };
  if (text(req.query.q)) {
    const q = searchRegex(req.query.q);
    filter.$or = [{ name: q }, { phone: phoneRegex(req.query.q) }, { email: q }];
  }
  const [tenants, leases, late, logins] = await Promise.all([
    Tenant.find(filter).sort({ name: 1 }).lean(),
    Lease.find({ account }).sort({ start: 1 }).populate(PLACE).lean(),
    Charge.find({ account, open: true, void: false, dueDate: { $lt: now } }).select('lease amount paid').lean(),
    User.find({ account, role: 'tenant' }).select('tenant').lean(),
  ]);
  const leasesOf = groupBy(leases, (l) => String(l.tenant));
  const lateOf = groupBy(late, (c) => String(c.lease));
  const joined = new Set(logins.map((u) => String(u.tenant)));
  res.json(tenants.map((t) => {
    const all = leasesOf.get(String(t._id)) || [];
    const lease = all.find((l) => l.status === 'active') || all.at(-1) || null;
    // A past tenant can still owe money from an earlier home.
    const homes = all.filter((l) => l.status === 'active' || l.balance > 0 || l === lease).map(({ _id, unit, property, status, balance }) => ({ _id, unit, property, status, balance }));
    return { ...t, lease, homes, current: lease?.status === 'active', balance: sum(all, (l) => l.balance), overdue: sum(all.flatMap((l) => lateOf.get(String(l._id)) || []), left), joined: joined.has(String(t._id)) };
  }));
});

router.post('/', async (req, res) => {
  const data = readTenant(req.body);
  const terms = req.body.lease ? await readLease(req, req.body.lease) : null; // checked before anything is saved
  const tenant = await Tenant.create({ ...data, account: req.account._id });
  try {
    if (terms) await moveIn(req, tenant, terms);
  } catch (err) {
    await Tenant.deleteOne({ _id: tenant._id });
    throw err;
  }
  res.status(201).json(tenant);
});

router.get('/:id', async (req, res) => {
  const tenant = await own(Tenant, req, req.params.id, 'tenant');
  const filter = { tenant: tenant._id };
  const [leases, charges, payments, repairs, login] = await Promise.all([
    Lease.find(filter).sort({ start: -1, createdAt: -1 }).populate(PLACE).lean(),
    Charge.find({ ...filter, void: false }).sort({ dueDate: -1, createdAt: -1 }).lean(),
    Payment.find(filter).sort({ date: -1, createdAt: -1 }).lean(),
    Repair.find(filter).select('-events').sort({ createdAt: -1 }).populate(PLACE).lean(),
    User.findOne(filter).select('email lastLoginAt').lean(),
  ]);
  res.json({ tenant, leases, charges, payments, repairs, login });
});

router.patch('/:id', async (req, res) => {
  const tenant = await own(Tenant, req, req.params.id, 'tenant');
  readTenant(req.body, tenant);
  await tenant.save();
  await User.updateOne({ tenant: tenant._id }, { name: tenant.name, phone: tenant.phone });
  res.json(tenant);
});

router.delete('/:id', async (req, res) => {
  const tenant = await own(Tenant, req, req.params.id, 'tenant');
  if (await Lease.exists({ tenant: tenant._id })) throw conflict('This tenant has rent records, so they cannot be deleted. Move them out instead.');
  await User.deleteOne({ tenant: tenant._id });
  await tenant.deleteOne();
  res.json({ ok: true });
});

// A new home for someone already on the books.
router.post('/:id/lease', async (req, res) => {
  const tenant = await own(Tenant, req, req.params.id, 'tenant');
  res.status(201).json(await moveIn(req, tenant, await readLease(req, req.body)));
});

// Each new link replaces the one before it.
router.post('/:id/invite', async (req, res) => {
  const tenant = await own(Tenant, req, req.params.id, 'tenant');
  if (await User.exists({ tenant: tenant._id })) throw conflict('This tenant already has a login.');
  const token = crypto.randomBytes(24).toString('hex');
  tenant.inviteHash = crypto.createHash('sha256').update(token).digest('hex');
  tenant.inviteExpires = new Date(Date.now() + 14 * 864e5);
  await tenant.save();
  res.json({ token, expires: tenant.inviteExpires });
});
router.delete('/:id/login', async (req, res) => {
  const tenant = await own(Tenant, req, req.params.id, 'tenant');
  await User.deleteOne({ tenant: tenant._id, account: req.account._id, role: 'tenant' });
  res.json({ ok: true });
});

export default router;
