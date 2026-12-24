import { Router } from 'express';
import Payment, { METHODS } from '../models/Payment.js';
import Lease from '../models/Lease.js';
import Charge from '../models/Charge.js';
import { bad, conflict, isId, money, number, text } from '../utils/http.js';
import { own, PLACE, WHO } from '../utils/scope.js';
import { nextNumber, settle } from '../utils/billing.js';
import { isDate, needDate, today } from '../utils/time.js';

const router = Router();

export async function readPayment(req, lease) {
  const { body } = req;
  const date = needDate(body.date || today(req.account.timezone), 'payment date');
  if (date > today(req.account.timezone)) throw bad('The payment date is in the future.');
  if (!METHODS.includes(body.method)) throw bad('Choose how it was paid.');
  const charge = body.charge ? await own(Charge, req, body.charge, 'bill', { lease: lease._id, void: false }) : null;
  return {
    account: lease.account, lease: lease._id, tenant: lease.tenant, unit: lease.unit, property: lease.property,
    amount: money(number(body.amount, 'Amount', { min: 0.01 })), date, method: body.method,
    reference: text(body.reference, 80), note: text(body.note, 300), charge: charge?._id,
  };
}

router.get('/', async (req, res) => {
  const filter = { account: req.account._id, status: ['pending', 'confirmed', 'rejected'].includes(req.query.status) ? req.query.status : 'confirmed' };
  if (isDate(req.query.from) && isDate(req.query.to)) filter.date = { $gte: req.query.from, $lte: req.query.to };
  if (isId(req.query.property)) filter.property = req.query.property;
  res.json(await Payment.find(filter).sort({ date: -1, createdAt: -1 }).limit(3000).populate(PLACE).populate(WHO).lean());
});

router.get('/:id', async (req, res) => {
  const payment = await own(Payment, req, req.params.id, 'payment');
  await payment.populate([...PLACE, WHO]);
  const lease = await Lease.findById(payment.lease).select('balance credit').lean();
  res.json({ ...payment.toObject(), lease });
});

router.post('/', async (req, res) => {
  const lease = await own(Lease, req, req.body.lease, 'lease');
  const data = await readPayment(req, lease);
  const payment = await Payment.create({ ...data, status: 'confirmed', receiptNo: await nextNumber(req.account._id, 'receiptSeq') });
  await settle(lease._id);
  res.status(201).json(await Payment.findById(payment._id));
});

// Answers to "I have paid" from a tenant.
router.post('/:id/confirm', async (req, res) => {
  const payment = await own(Payment, req, req.params.id, 'payment');
  const saved = await Payment.findOneAndUpdate({ _id: payment._id, status: 'pending' }, { status: 'confirmed' });
  if (!saved) throw conflict('This payment has already been answered.');
  await Payment.updateOne({ _id: payment._id }, { receiptNo: await nextNumber(req.account._id, 'receiptSeq') });
  await settle(payment.lease);
  res.json(await Payment.findById(payment._id));
});
router.post('/:id/reject', async (req, res) => {
  const payment = await own(Payment, req, req.params.id, 'payment');
  const saved = await Payment.findOneAndUpdate({ _id: payment._id, status: 'pending' }, { status: 'rejected', reason: text(req.body.reason, 200) }, { returnDocument: 'after' });
  if (!saved) throw conflict('This payment has already been answered.');
  res.json(saved);
});

router.delete('/:id', async (req, res) => {
  const payment = await own(Payment, req, req.params.id, 'payment');
  if (payment.method === 'deposit') throw conflict('This is part of a move-out settlement and cannot be deleted.');
  await payment.deleteOne();
  await settle(payment.lease);
  res.json({ ok: true });
});

export default router;
