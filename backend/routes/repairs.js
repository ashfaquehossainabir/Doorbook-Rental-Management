// Landlords reach every repair in their account; tenants only the ones for their own home.
import crypto from 'node:crypto';
import express, { Router } from 'express';
import Repair, { REPAIR_KINDS, REPAIR_STATUS } from '../models/Repair.js';
import Photo from '../models/Photo.js';
import Property from '../models/Property.js';
import Unit from '../models/Unit.js';
import Lease from '../models/Lease.js';
import Charge from '../models/Charge.js';
import Expense from '../models/Expense.js';
import { only } from '../middleware/auth.js';
import { bad, conflict, money, needText, number, text } from '../utils/http.js';
import { own, PLACE, WHO } from '../utils/scope.js';
import { nextNumber, settle } from '../utils/billing.js';
import { addDays, needDate, today } from '../utils/time.js';

const router = Router();
const MAX_PHOTOS = 6;
const NAMES = { new: 'New', scheduled: 'Visit planned', working: 'In progress', done: 'Done', cancelled: 'Cancelled' };

const isTenant = (req) => req.user.role === 'tenant';
const reach = (req) => (isTenant(req) ? { tenant: req.user.tenant } : {});
const get = (req) => own(Repair, req, req.params.id, 'repair', reach(req));
const say = (req, kind, words) => ({ kind, text: words, name: req.user.name, role: req.user.role });
async function show(req, id) {
  const r = await Repair.findById(id).populate(PLACE).populate(WHO).lean();
  if (isTenant(req)) for (const key of ['cost', 'paidBy', 'unseen']) delete r[key];
  return r;
}
const kindOf = (value) => {
  if (!REPAIR_KINDS.includes(value)) throw bad('Choose what needs fixing.');
  return value;
};

router.get('/', async (req, res) => {
  const list = await Repair.find({ account: req.account._id, ...reach(req) }).select(isTenant(req) ? '-events -cost -paidBy' : '-events').sort({ createdAt: -1 }).limit(1000).populate(PLACE).populate(WHO).lean();
  res.json(list);
});

router.post('/', async (req, res) => {
  const { body } = req;
  const data = {
    title: needText(body.title, 'A short title', 100), details: text(body.details, 2000), kind: kindOf(body.kind),
    urgent: Boolean(body.urgent), access: text(body.access, 200),
  };
  if (isTenant(req)) {
    const lease = await Lease.findOne({ tenant: req.user.tenant, status: 'active' });
    if (!lease) throw conflict('You have no current home here, so a request cannot be sent.');
    Object.assign(data, { property: lease.property, unit: lease.unit, tenant: req.user.tenant, fromTenant: true, unseen: true });
  } else {
    const property = await own(Property, req, body.property, 'property');
    data.property = property._id;
    if (body.unit) {
      const unit = await own(Unit, req, body.unit, 'unit', { property: property._id });
      data.unit = unit._id;
      data.tenant = (await Lease.findOne({ unit: unit._id, status: 'active' }))?.tenant;
      data.unseenTenant = Boolean(data.tenant);
    }
  }
  const repair = await Repair.create({ ...data, account: req.account._id, ref: await nextNumber(req.account._id, 'repairSeq'), events: [say(req, 'status', 'Reported')] });
  res.status(201).json(await show(req, repair._id));
});

router.get('/:id', async (req, res) => {
  const repair = await get(req);
  await Repair.updateOne({ _id: repair._id }, isTenant(req) ? { unseenTenant: false } : { unseen: false }, { timestamps: false });
  res.json(await show(req, repair._id));
});

router.patch('/:id', only('landlord'), async (req, res) => {
  const repair = await get(req);
  const { body } = req;
  const before = { status: repair.status, visitOn: repair.visitOn };
  if ('title' in body) repair.title = needText(body.title, 'A short title', 100);
  if ('details' in body) repair.details = text(body.details, 2000);
  if ('kind' in body) repair.kind = kindOf(body.kind);
  if ('urgent' in body) repair.urgent = Boolean(body.urgent);
  if ('worker' in body) repair.worker = text(body.worker, 80);
  if ('workerPhone' in body) repair.workerPhone = text(body.workerPhone, 40);
  if ('visitOn' in body) repair.visitOn = body.visitOn ? needDate(body.visitOn, 'visit date') : undefined;
  if ('status' in body) {
    if (!REPAIR_STATUS.includes(body.status)) throw bad('Choose a status.');
    repair.status = body.status;
    if (body.status !== before.status) repair.doneAt = body.status === 'done' ? new Date() : undefined;
  }
  // Naming a day for a new request is the same as planning it.
  if (repair.visitOn && repair.visitOn !== before.visitOn && repair.status === 'new') repair.status = 'scheduled';
  if (repair.status !== before.status) repair.events.push(say(req, 'status', NAMES[repair.status]));
  if (repair.visitOn && repair.visitOn !== before.visitOn) {
    repair.events.push(say(req, 'status', `Visit planned for ${new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(repair.visitOn))}`));
  }
  if (repair.tenant && repair.isModified('events')) repair.unseenTenant = true;
  if ('cost' in body) await setCost(req, repair, body);
  await repair.save();
  res.json(await show(req, repair._id));
});

// The cost becomes one of the landlord's expenses, or a bill for the tenant. Changing it later
// updates that same record instead of adding another.
async function setCost(req, repair, body) {
  const cost = money(number(body.cost || 0, 'Cost'));
  const paidBy = body.paidBy === 'tenant' ? 'tenant' : 'landlord';
  const now = today(req.account.timezone);
  const bill = await Charge.findOne({ repair: repair._id, void: false });
  if (cost > 0 && paidBy === 'tenant') {
    const lease = repair.tenant && (await Lease.findOne({ tenant: repair.tenant, unit: repair.unit }).sort({ start: -1 }));
    if (!lease) throw conflict('No tenant is linked to this repair, so the cost cannot be billed to one.');
    if (bill) await Charge.updateOne({ _id: bill._id }, { amount: cost });
    else {
      await Charge.create({
        account: lease.account, lease: lease._id, tenant: lease.tenant, unit: lease.unit, property: lease.property, repair: repair._id,
        kind: 'repair', label: `Repair: ${repair.title}`.slice(0, 80), period: now.slice(0, 7), dueDate: addDays(now, 7), amount: cost,
      });
    }
    await Expense.deleteOne({ repair: repair._id });
    await settle(lease._id);
  } else {
    if (bill) {
      await Charge.updateOne({ _id: bill._id }, { void: true, open: false });
      await settle(bill.lease);
    }
    if (cost > 0) {
      await Expense.updateOne(
        { repair: repair._id },
        { $set: { amount: cost, vendor: repair.worker }, $setOnInsert: { account: repair.account, property: repair.property, kind: 'repair', title: repair.title, date: now, paidOn: now } },
        { upsert: true }
      );
    } else await Expense.deleteOne({ repair: repair._id });
  }
  repair.cost = cost || undefined;
  repair.paidBy = cost ? paidBy : undefined;
}

router.post('/:id/comments', async (req, res) => {
  const repair = await get(req);
  repair.events.push(say(req, 'comment', needText(req.body.text, 'A message', 1000)));
  if (isTenant(req)) repair.unseen = true;
  else if (repair.tenant) repair.unseenTenant = true;
  await repair.save();
  res.json(await show(req, repair._id));
});

// Tenants can take back a request nobody has started on.
router.post('/:id/cancel', only('tenant'), async (req, res) => {
  const repair = await get(req);
  if (!['new', 'scheduled'].includes(repair.status)) throw conflict('Work on this has started. Send a message instead.');
  repair.status = 'cancelled';
  repair.unseen = true;
  repair.events.push(say(req, 'status', 'Cancelled'));
  await repair.save();
  res.json(await show(req, repair._id));
});

function imageType(b) {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 12 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
router.post('/:id/photos', express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '3mb' }), async (req, res) => {
  const repair = await get(req);
  const mime = Buffer.isBuffer(req.body) && imageType(req.body);
  if (!mime) throw bad('Choose a JPG, PNG or WebP photo.');
  const key = crypto.randomBytes(18).toString('hex');
  await Photo.create({ key, account: req.account._id, repair: repair._id, mime, data: req.body });
  const saved = await Repair.updateOne({ _id: repair._id, [`photos.${MAX_PHOTOS - 1}`]: { $exists: false } }, { $push: { photos: key } });
  if (!saved.modifiedCount) {
    await Photo.deleteOne({ key });
    throw bad(`A repair can have up to ${MAX_PHOTOS} photos.`);
  }
  res.status(201).json(await show(req, repair._id));
});

router.delete('/:id', only('landlord'), async (req, res) => {
  const repair = await get(req);
  if ((await Expense.exists({ repair: repair._id })) || (await Charge.exists({ repair: repair._id, void: false }))) throw conflict('This repair has a cost recorded. Set the cost to 0 first.');
  await Photo.deleteMany({ repair: repair._id });
  await repair.deleteOne();
  res.json({ ok: true });
});

export default router;
