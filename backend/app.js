import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { only, requireAuth } from './middleware/auth.js';
import auth from './routes/auth.js';
import account from './routes/account.js';
import properties from './routes/properties.js';
import tenants from './routes/tenants.js';
import leases from './routes/leases.js';
import charges from './routes/charges.js';
import payments from './routes/payments.js';
import repairs from './routes/repairs.js';
import expenses from './routes/expenses.js';
import notices from './routes/notices.js';
import insights from './routes/insights.js';
import portal from './routes/portal.js';
import Photo from './models/Photo.js';
import { ensureBills } from './utils/billing.js';
import { missing, text } from './utils/http.js';

const app = express();
app.set('trust proxy', 1); // Render and similar hosts sit behind one proxy
const origins = (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((o) => o.trim().replace(/\/$/, ''));
app.use(helmet());
app.use(cors({ origin: origins }));
app.use(express.json({ limit: '200kb' }));
app.use((req, _res, next) => {
  if (!req.body || typeof req.body !== 'object') req.body = {};
  next();
});

app.get('/api/health', (_req, res) => res.json({ ok: true, database: mongoose.connection.readyState === 1 }));
// Photo addresses are long and random, so only people who can open the repair ever learn them.
app.get('/api/photos/:key', async (req, res) => {
  const photo = await Photo.findOne({ key: text(req.params.key, 60) }).lean();
  if (!photo) throw missing('Photo');
  res.set({ 'Content-Type': photo.mime, 'Cache-Control': 'private, max-age=31536000, immutable', 'Cross-Origin-Resource-Policy': 'cross-origin' });
  res.send(photo.data.buffer ? Buffer.from(photo.data.buffer) : photo.data);
});

// Rent and other repeating bills are made the first time anyone opens the app each day,
// so no separate scheduler has to be running.
const upToDate = async (req, _res, next) => {
  await ensureBills(req.account);
  next();
};
const landlord = [requireAuth, only('landlord'), upToDate];

app.use('/api/auth', auth);
app.use('/api/account', landlord, account);
app.use('/api/properties', landlord, properties);
app.use('/api/tenants', landlord, tenants);
app.use('/api/leases', landlord, leases);
app.use('/api/charges', landlord, charges);
app.use('/api/payments', landlord, payments);
app.use('/api/expenses', landlord, expenses);
app.use('/api/notices', landlord, notices);
app.use('/api/repairs', requireAuth, repairs); // landlord and tenant, each with their own reach
app.use('/api/portal', requireAuth, only('tenant'), upToDate, portal);
app.use('/api', landlord, insights);

app.use((_req, res) => res.status(404).json({ message: 'Route not found.' }));
app.use((err, _req, res, _next) => {
  if (err.name === 'ValidationError') {
    const first = Object.values(err.errors)[0];
    return res.status(400).json({ message: `Check the ${first.path} field and try again.` });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'The request could not be read. Please try again.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'That is too large to save at once.' });
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ message: status >= 500 ? 'Something went wrong on our side. Please try again.' : err.message });
});

export default app;
