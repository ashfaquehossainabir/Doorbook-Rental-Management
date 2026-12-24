import { Router } from 'express';
import Expense, { EXPENSE_KINDS } from '../models/Expense.js';
import Property from '../models/Property.js';
import { bad, conflict, isId, money, needText, number, text } from '../utils/http.js';
import { own } from '../utils/scope.js';
import { recheck } from '../utils/billing.js';
import { isDate, needDate, today } from '../utils/time.js';

const router = Router();
const PLACE = { path: 'property', select: 'name' };

// Bills paid or dated inside the range, plus everything still unpaid.
router.get('/', async (req, res) => {
  const filter = { account: req.account._id };
  if (isDate(req.query.from) && isDate(req.query.to)) {
    const range = { $gte: req.query.from, $lte: req.query.to };
    filter.$or = [{ paidOn: range }, { paidOn: { $exists: false } }];
  }
  if (isId(req.query.property)) filter.property = req.query.property;
  res.json(await Expense.find(filter).sort({ date: -1, createdAt: -1 }).limit(3000).populate(PLACE).lean());
});

async function read(req, e = {}) {
  const { body } = req;
  if ('title' in body || !e._id) e.title = needText(body.title, 'What it was for', 100);
  if ('amount' in body || !e._id) e.amount = money(number(body.amount, 'Amount', { min: 0.01 }));
  if ('kind' in body) {
    if (!EXPENSE_KINDS.includes(body.kind)) throw bad('Choose a type.');
    e.kind = body.kind;
  }
  if ('property' in body) e.property = body.property ? (await own(Property, req, body.property, 'property'))._id : undefined;
  if ('date' in body || !e._id) {
    const date = needDate(body.date, 'date');
    // A bill for the 31st falls on the 28th in February. Saving that one must not move the later ones.
    if (date !== e.date) e.day = Number(date.slice(8));
    e.date = date;
  }
  if ('paid' in body) {
    const paidOn = body.paid ? needDate(body.paidOn || today(req.account.timezone), 'payment date') : undefined;
    if (paidOn > today(req.account.timezone)) throw bad('The payment date is in the future.');
    e.paidOn = paidOn;
  }
  if ('vendor' in body) e.vendor = text(body.vendor, 80);
  if ('note' in body) e.note = text(body.note, 500);
  if ('repeat' in body) e.repeat = Boolean(body.repeat);
  return e;
}

router.post('/', async (req, res) => {
  const expense = await Expense.create({ ...(await read(req)), account: req.account._id });
  recheck(req.account);
  res.status(201).json(expense);
});
router.patch('/:id', async (req, res) => {
  const expense = await own(Expense, req, req.params.id, 'expense');
  if (expense.repair && 'amount' in req.body && Number(req.body.amount) !== expense.amount) throw conflict('Change this cost on the repair itself.');
  await read(req, expense);
  // Only the newest bill in a monthly series may repeat, or months would be made twice.
  if (expense.repeat && expense.series && (await Expense.exists({ series: expense.series, _id: { $ne: expense._id }, date: { $gt: expense.date } }))) throw conflict('Turn repeating on from the newest bill of this kind.');
  await expense.save();
  recheck(req.account);
  res.json(expense);
});
router.delete('/:id', async (req, res) => {
  const expense = await own(Expense, req, req.params.id, 'expense');
  if (expense.repair) throw conflict('This cost comes from a repair. Set the cost to 0 there instead.');
  await expense.deleteOne();
  res.json({ ok: true });
});

export default router;
