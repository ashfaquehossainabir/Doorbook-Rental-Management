import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import User from '../models/User.js';
import Account from '../models/Account.js';
import Tenant from '../models/Tenant.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { sendResetEmail } from '../utils/mailer.js';
import { HttpError, bad, conflict, needEmail, needPassword, needText, text } from '../utils/http.js';
import { isTimezone } from '../utils/time.js';

const router = Router();
const limit = (max, minutes, options) =>
  rateLimit({
    windowMs: minutes * 60_000,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    ...options,
    message: { message: 'Too many attempts. Wait a few minutes and try again.' },
  });

const hash = (token) => crypto.createHash('sha256').update(token).digest('hex');
const unusedHash = bcrypt.hashSync(crypto.randomUUID(), 11);

const taken = () => conflict('An account with this email already exists. Sign in instead.');

function clean(user) {
  const { password, tokenVersion, resetHash, resetExpires, ...rest } = user.toObject();
  return rest;
}
// Tenants only get what their portal shows, not the landlord's settings.
function accountFor(user, account) {
  if (user.role === 'landlord') return account;
  const { _id, name, phone, address, currency, timezone, payInfo, emergency } = account;
  return { _id, name, phone, address, currency, timezone, payInfo, emergency };
}
const session = (user, account, remember) => ({ token: signToken(user, remember), user: clean(user), account: accountFor(user, account) });

router.post('/signup', limit(20, 60), async (req, res) => {
  const name = needText(req.body.name, 'Your name', 80);
  const email = needEmail(req.body.email);
  const password = needPassword(req.body.password);
  const phone = text(req.body.phone, 40);
  if (await User.exists({ email })) throw taken();
  const account = await Account.create({ name: text(req.body.accountName, 80) || name, phone, timezone: isTimezone(req.body.timezone) ? req.body.timezone : 'Asia/Dhaka' });
  let user;
  try {
    user = await User.create({ account: account._id, name, email, password, phone, role: 'landlord' });
  } catch (err) {
    // Two signups with one email at the same moment: leave nothing half-made behind.
    await Account.deleteOne({ _id: account._id });
    if (err.code === 11000) throw taken();
    throw err;
  }
  res.status(201).json(session(user, account, true));
});

// Tenants join with a link from their landlord.
async function invited(token) {
  const tenant = await Tenant.findOne({ inviteHash: hash(text(token, 200)), inviteExpires: { $gt: new Date() } });
  if (!tenant) throw new HttpError(404, 'This invitation has expired or was already used. Ask your landlord for a new link.');
  return tenant;
}
router.get('/invite/:token', limit(60, 15), async (req, res) => {
  const tenant = await invited(req.params.token);
  const account = await Account.findById(tenant.account);
  res.json({ name: tenant.name, email: tenant.email || '', landlord: account.name });
});
router.post('/join', limit(20, 60), async (req, res) => {
  const email = needEmail(req.body.email);
  const password = needPassword(req.body.password);
  const tenant = await invited(req.body.token);
  if (await User.exists({ email })) throw taken();
  let user;
  try {
    user = await User.create({ account: tenant.account, tenant: tenant._id, name: tenant.name, phone: tenant.phone, email, password, role: 'tenant' });
  } catch (err) {
    if (err.code === 11000) throw taken();
    throw err;
  }
  await Tenant.updateOne({ _id: tenant._id }, { $unset: { inviteHash: 1, inviteExpires: 1 }, ...(!tenant.email && { $set: { email } }) });
  res.status(201).json(session(user, await Account.findById(tenant.account), true));
});

// Only failed tries count, so people sharing one connection do not lock each other out.
router.post('/login', limit(20, 15, { skipSuccessfulRequests: true }), async (req, res) => {
  const email = text(req.body.email, 254).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const user = await User.findOne({ email }).select('+password +tokenVersion');
  const ok = await bcrypt.compare(password, user?.password || unusedHash);
  if (!user || !ok) throw new HttpError(401, 'The email or password is not right.');
  await User.updateOne({ _id: user._id }, { lastLoginAt: new Date() });
  res.json(session(user, await Account.findById(user.account), Boolean(req.body.remember)));
});

router.post('/forgot', limit(8, 60), async (req, res) => {
  const email = needEmail(req.body.email);
  const user = await User.findOne({ email });
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    await User.updateOne({ _id: user._id }, { resetHash: hash(token), resetExpires: new Date(Date.now() + 30 * 60_000) });
    const site = (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim().replace(/\/$/, '');
    sendResetEmail(user, `${site}/reset-password?token=${token}`).catch((err) => console.error('Reset email failed:', err.message));
  }
  res.json({ message: 'If an account uses this email, a reset link is on its way.' });
});

router.post('/reset', limit(20, 60), async (req, res) => {
  const password = needPassword(req.body.password);
  const user = await User.findOneAndUpdate(
    { resetHash: hash(text(req.body.token, 200)), resetExpires: { $gt: new Date() } },
    { $unset: { resetHash: 1, resetExpires: 1 }, $inc: { tokenVersion: 1 } }
  );
  if (!user) throw bad('This reset link has expired or was already used. Ask for a new one.');
  user.password = password;
  await user.save();
  res.json({ message: 'Password changed. You can sign in now.' });
});

router.get('/me', requireAuth, (req, res) => res.json({ user: clean(req.user), account: accountFor(req.user, req.account) }));

router.patch('/me', requireAuth, async (req, res) => {
  const { user, body } = req;
  if ('name' in body) user.name = needText(body.name, 'Your name', 80);
  if ('phone' in body) user.phone = text(body.phone, 40);
  await user.save();
  res.json(clean(user));
});

router.post('/change-password', limit(20, 15), requireAuth, async (req, res) => {
  const user = await User.findById(req.user._id).select('+password +tokenVersion');
  if (!(await user.checkPassword(String(req.body.current || '')))) throw bad('Your current password is not right.');
  user.password = needPassword(req.body.password);
  user.tokenVersion = (user.tokenVersion || 0) + 1; // signs out other devices
  await user.save();
  res.json({ token: signToken(user, true) });
});

export default router;
