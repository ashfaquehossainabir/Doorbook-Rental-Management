import { Router } from 'express';
import { bad, needText, number, text } from '../utils/http.js';
import { isTimezone, today } from '../utils/time.js';
import { recheck } from '../utils/billing.js';

const router = Router();

router.patch('/', async (req, res) => {
  const { account, body } = req;
  if ('name' in body) account.name = needText(body.name, 'Name', 80);
  if ('phone' in body) account.phone = text(body.phone, 40);
  if ('address' in body) account.address = text(body.address, 200);
  if ('payInfo' in body) account.payInfo = text(body.payInfo, 600);
  if ('emergency' in body) account.emergency = text(body.emergency, 200);
  if ('reminder' in body) account.reminder = needText(body.reminder, 'Reminder message', 600);
  if ('timezone' in body) {
    if (!isTimezone(body.timezone)) throw bad('Choose a valid time zone.');
    account.timezone = body.timezone;
  }
  if ('currency' in body) {
    if (typeof body.currency !== 'string' || !/^[A-Z]{3}$/.test(body.currency)) throw bad('Choose a valid currency.');
    account.currency = body.currency;
  }
  if ('dueDay' in body) account.dueDay = Math.round(number(body.dueDay, 'Due day', { min: 1, max: 28 }));
  if (body.lateFee && typeof body.lateFee === 'object') {
    const on = Boolean(body.lateFee.on);
    const was = account.lateFee;
    account.lateFee = {
      on,
      // While it is off its fields are hidden, so an empty one keeps its last value.
      amount: number(on ? body.lateFee.amount : body.lateFee.amount || was.amount, 'Late fee', { min: on ? 1 : 0 }),
      graceDays: Math.round(number(on ? body.lateFee.graceDays : body.lateFee.graceDays || was.graceDays, 'Days of grace', { max: 60 })),
      since: on ? (was.on && was.since) || `${today(account.timezone).slice(0, 7)}-01` : undefined, // never for rent from before it was turned on
    };
  }
  await account.save();
  recheck(account);
  res.json(account);
});

export default router;
