// What a signed-in tenant sees and can do. Everything is limited to their own tenant record.
import { Router } from 'express';
import Tenant from '../models/Tenant.js';
import Lease from '../models/Lease.js';
import Charge from '../models/Charge.js';
import Payment from '../models/Payment.js';
import Repair from '../models/Repair.js';
import Notice from '../models/Notice.js';
import { conflict, isId } from '../utils/http.js';
import { PLACE } from '../utils/scope.js';
import { today } from '../utils/time.js';
import { readPayment } from './payments.js';

const router = Router();

router.get('/', async (req, res) => {
  const filter = { tenant: req.user.tenant };
  const [tenant, leases, charges, payments, repairs] = await Promise.all([
    Tenant.findById(req.user.tenant).select('-notes').lean(),
    Lease.find(filter).select('-rev -billFrom -billedThrough').sort({ start: -1, createdAt: -1 }).populate([PLACE[0], { path: 'property', select: 'name area address tint type caretaker caretakerPhone' }]).lean(),
    Charge.find({ ...filter, void: false }).sort({ dueDate: -1, createdAt: -1 }).lean(),
    Payment.find(filter).sort({ date: -1, createdAt: -1 }).lean(),
    Repair.find(filter).select('-events -cost -paidBy').sort({ createdAt: -1 }).lean(),
  ]);
  const lease = leases.find((l) => l.status === 'active') || leases[0] || null;
  const notices = lease?.status === 'active' ? await Notice.find({ account: req.account._id, $or: [{ property: { $exists: false } }, { property: null }, { property: lease.property._id }] }).sort({ createdAt: -1 }).limit(20).lean() : [];
  res.json({ today: today(req.account.timezone), tenant, lease, leases, charges, payments, repairs, notices });
});

// "I have paid": waits for the landlord to confirm before it counts.
router.post('/payments', async (req, res) => {
  // For the home they name, or their current one. An earlier home can still have unpaid bills.
  const { lease: home, charge } = req.body;
  const bill = isId(charge) ? await Charge.findOne({ _id: charge, tenant: req.user.tenant }).select('lease').lean() : null;
  const wanted = isId(home) ? home : bill?.lease;
  const lease = await Lease.findOne({ tenant: req.user.tenant, ...(wanted && { _id: wanted }) }).sort({ status: 1, start: -1 });
  if (!lease) throw conflict('There is no lease to pay for.');
  const data = await readPayment(req, lease);
  if ((await Payment.countDocuments({ tenant: req.user.tenant, status: 'pending' })) >= 5) throw conflict('Your landlord has several payments from you to confirm. Wait for those first.');
  res.status(201).json(await Payment.create({ ...data, status: 'pending', fromTenant: true }));
});
router.delete('/payments/:id', async (req, res) => {
  const gone = await Payment.findOneAndDelete({ _id: /^[a-f\d]{24}$/i.test(req.params.id) ? req.params.id : null, tenant: req.user.tenant, status: 'pending' });
  if (!gone) throw conflict('This payment has already been answered.');
  res.json({ ok: true });
});

export default router;
