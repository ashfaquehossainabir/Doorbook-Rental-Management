// Fills the database with a demo landlord: npm run seed
// Only the demo account is replaced. Other accounts in the database are left alone.
import 'dotenv/config';
import mongoose from 'mongoose';
import Account from './models/Account.js';
import User from './models/User.js';
import Property from './models/Property.js';
import Unit from './models/Unit.js';
import Tenant from './models/Tenant.js';
import Lease from './models/Lease.js';
import Charge from './models/Charge.js';
import Payment from './models/Payment.js';
import Repair from './models/Repair.js';
import Expense from './models/Expense.js';
import Notice from './models/Notice.js';
import Photo from './models/Photo.js';
import { billLease, settle } from './utils/billing.js';
import { addDays, addMonths, today } from './utils/time.js';
import { groupBy } from './utils/group.js';

const LANDLORD = 'landlord@doorbook.demo';
const TENANT = 'tenant@doorbook.demo';
const PASSWORD = 'demo1234';

await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/doorbook');
await Promise.all(Object.values(mongoose.models).map((m) => m.init()));

const old = await User.findOne({ email: LANDLORD });
if (old) {
  await Promise.all([User, Property, Unit, Tenant, Lease, Charge, Payment, Repair, Expense, Notice, Photo].map((M) => M.deleteMany({ account: old.account })));
  await Account.deleteOne({ _id: old.account });
}

// The same numbers on every run.
let state = 11;
const random = () => ((state = (state * 48271) % 2147483647) / 2147483647);
const pick = (list) => list[Math.floor(random() * list.length)];
const between = (a, b) => a + Math.floor(random() * (b - a + 1));

const account = await Account.create({
  name: 'Rahman Properties', phone: '01711-204060', address: 'House 14, Road 7, Dhanmondi, Dhaka', dueDay: 10,
  rates: { electricity: 9.5, water: 18 }, receiptSeq: 1000,
  payInfo: 'bKash or Nagad (personal): 01711-204060\nBank: City Bank, Dhanmondi branch, A/C 2501 7734 001\nPlease use your flat number as the reference.',
  emergency: 'Gas leak, fire or flooding: call 01711-204060 at any hour.',
});
const id = account._id;
const now = today(account.timezone);
const month = now.slice(0, 7);
const dayNo = Number(now.slice(8));
await User.create({ account: id, name: 'Anwar Rahman', email: LANDLORD, password: PASSWORD, phone: account.phone, role: 'landlord' });

const places = [
  { name: 'Rahman Villa', type: 'building', area: 'Dhanmondi', address: 'House 14, Road 7', caretaker: 'Abdul Malek', caretakerPhone: '01819-330144', floors: 5, per: 2, beds: 3, size: 1450, rent: 42000 },
  { name: 'Lake View House', type: 'building', area: 'Uttara', address: 'House 31, Road 12, Sector 7', caretaker: 'Nur Islam', caretakerPhone: '01917-552210', floors: 4, per: 2, beds: 2, size: 1100, rent: 28000 },
  { name: 'Station Road Shops', type: 'commercial', area: 'Mirpur 10', address: '22 Station Road', floors: 1, per: 4, beds: 0, size: 240, rent: 18000 },
  { name: 'Green Cottage', type: 'house', area: 'Bashundhara R/A', address: 'Block D, Road 4, House 118', floors: 1, per: 1, beds: 4, size: 2200, rent: 75000 },
];
const units = [];
for (const [i, p] of places.entries()) {
  const property = await Property.create({ account: id, name: p.name, type: p.type, area: p.area, address: p.address, caretaker: p.caretaker, caretakerPhone: p.caretakerPhone, tint: i });
  for (let f = 0; f < p.floors; f += 1) {
    for (let n = 0; n < p.per; n += 1) {
      const label = p.type === 'commercial' ? `Shop ${n + 1}` : p.type === 'house' ? 'Whole house' : `${f + 1}${'AB'[n]}`;
      units.push(await Unit.create({ account: id, property: property._id, label, floor: p.type === 'building' ? f + 1 : 0, beds: p.beds, baths: p.beds ? Math.max(1, p.beds - 1) : 1, size: p.size, rent: p.rent + f * 500 }));
    }
  }
}

const people = [
  ['Nusrat Jahan', 'Bank officer'], ['Imran Hossain', 'Software engineer'], ['Farzana Akter', 'Teacher'], ['Rafiqul Islam', 'Civil engineer'], ['Tahmina Begum', 'Doctor'],
  ['Sajid Karim', 'Architect'], ['Mahbub Alam', 'Accountant'], ['Sadia Afrin', 'Designer'], ['Kamal Uddin', 'Import business'], ['Rumana Haque', 'NGO manager'],
  ['Shafiq Ahmed', 'Journalist'], ['Lubna Yasmin', 'Pharmacist'], ['Arif Chowdhury', 'Sales manager'], ['Mitu Rani Das', 'Nurse'], ['Zahid Hasan', 'Airline staff'], ['Omar Faruque', 'Lecturer'],
  ['Hasan Tailors', 'Tailoring shop'], ['Mayer Doa Store', 'Grocery shop'], ['Digital Print Point', 'Print shop'], ['Claire Bennett', 'School principal'],
];
const empty = new Set(['5B', 'Shop 4']); // one flat and one shop stand vacant
const offMarket = '4B';
const leases = [];
let k = 0;
const [villa, lake] = [units[0].property, units[10].property];
for (const unit of units) {
  if (unit.property.equals(lake) && unit.label === offMarket) { unit.off = true; unit.notes = 'Bathroom being renovated'; await unit.save(); continue; }
  if ((unit.property.equals(villa) && empty.has(unit.label)) || unit.label === 'Shop 4') continue;
  const [name, occupation] = people[k];
  const shop = name.split(' ').length > 2 && unit.label.startsWith('Shop');
  const tenant = await Tenant.create({
    account: id, name, occupation, phone: `017${between(10, 99)}-${between(100000, 999999)}`, email: k === 1 ? TENANT : k % 2 ? '' : `${name.toLowerCase().split(' ').slice(0, 2).join('.')}@example.com`,
    idNumber: String(between(1000000000, 9999999999)), people: shop ? 1 : between(2, 5), emergencyName: shop ? '' : pick(['Brother', 'Sister', 'Father', 'Mother']), emergencyPhone: shop ? '' : `018${between(10, 99)}-${between(100000, 999999)}`,
  });
  const ago = k === 6 ? 2 : k === 12 ? 5 : between(12, 34);
  const start = `${addMonths(month, -ago)}-01`;
  const lease = await Lease.create({
    account: id, property: unit.property, unit: unit._id, tenant: tenant._id, start, rent: unit.rent, dueDay: 10, deposit: unit.rent * 2, prorate: true,
    end: k === 2 ? addDays(now, 24) : k === 8 ? addDays(now, 51) : `${addMonths(month, 12 - (ago % 12) + 2)}-28`,
    extras: unit.property.equals(villa) ? [{ label: 'Service charge', amount: 3500 }] : unit.property.equals(lake) ? [{ label: 'Service charge', amount: 2500 }] : [],
    billFrom: [start.slice(0, 7), addMonths(month, -11)].sort().at(-1),
  });
  leases.push({ lease, tenant, unit, k });
  k += 1;
}

// How far behind each tenant is, so the demo shows every state of a door.
const behind = { 3: 1, 9: 2, 15: 1, 17: 1 };
let receipt = 1000;
const payments = [];
const bills = [];
for (const { lease, unit, k: n } of leases) {
  await billLease(lease, now);
  let meter = between(1200, 5200);
  for (let p = lease.billFrom; p < month; p = addMonths(p, 1)) {
    const used = between(120, 340);
    if (!unit.label.startsWith('Whole')) bills.push({ account: id, lease: lease._id, tenant: lease.tenant, unit: unit._id, property: unit.property, kind: 'electricity', label: 'Electricity', period: p, dueDate: `${addMonths(p, 1)}-10`, amount: used * 9.5, meter: { prev: meter, current: meter + used, rate: 9.5 } });
    meter += used;
  }
}
await Charge.insertMany(bills);
for (const { lease, k: n } of leases) {
  const charges = await Charge.find({ lease: lease._id }).lean();
  const stop = behind[n] ? addMonths(month, 1 - behind[n]) : null;
  for (const [due, list] of [...groupBy(charges, (c) => c.dueDate)].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (stop && due.slice(0, 7) >= stop) continue;
    if (due.slice(0, 7) === month && dayNo < 10 && n % 3) continue; // early in the month, most have not paid yet
    const wanted = addDays(due, between(-7, 3));
    const amount = Math.round(list.reduce((t, c) => t + c.amount, 0) * 100) / 100;
    payments.push({ account: id, lease: lease._id, tenant: lease.tenant, unit: lease.unit, property: lease.property, amount: n === 12 && due.slice(0, 7) === month ? Math.round(amount / 2) : amount, date: wanted > now ? now : wanted, method: pick(['bkash', 'bkash', 'nagad', 'bank', 'cash', 'cash']), status: 'confirmed' });
  }
}
payments.sort((a, b) => (a.date < b.date ? -1 : 1));
for (const p of payments) p.receiptNo = ++receipt;
await Payment.insertMany(payments);
for (const { lease } of leases) await settle(lease._id);

const imran = leases[1];
await User.create({ account: id, tenant: imran.tenant._id, name: imran.tenant.name, email: TENANT, password: PASSWORD, phone: imran.tenant.phone, role: 'tenant' });
const owing = leases[3];
const owed = await Lease.findById(owing.lease._id).lean();
await Payment.create({ account: id, lease: owed._id, tenant: owed.tenant, unit: owed.unit, property: owed.property, amount: owed.balance, date: now, method: 'bkash', reference: '9HK2LM71QX', status: 'pending', fromTenant: true });

const at = (days, hour = 9) => new Date(Date.now() - days * 864e5 + (hour - 12) * 36e5);
const repair = (n, ago, fields, talk = []) => {
  const { lease, tenant } = leases[n];
  return {
    account: id, property: lease.property, unit: lease.unit, tenant: tenant._id, fromTenant: true, createdAt: at(ago), ...fields,
    events: [{ kind: 'status', text: 'Reported', name: tenant.name, role: 'tenant', at: at(ago) }, ...talk.map(([role, kind, text, days]) => ({ role, kind, text, name: role === 'tenant' ? tenant.name : 'Anwar Rahman', at: at(days) }))],
  };
};
const repairs = [
  repair(1, 1, { title: 'Kitchen sink is leaking', kind: 'plumbing', details: 'Water drips from the pipe under the sink. I have put a bucket there, but it fills up overnight.', urgent: true, access: 'After 6 PM, or any time on Friday', unseen: true }),
  repair(4, 3, { title: 'Bedroom socket sparks', kind: 'electrical', details: 'The socket by the window sparks when I plug in the iron.', urgent: true, status: 'scheduled', worker: 'Jamal Electric', workerPhone: '01715-909012', visitOn: addDays(now, 1), access: 'Mornings before 10' }, [['landlord', 'status', 'Visit planned', 2], ['landlord', 'comment', 'Please do not use that socket until Jamal has looked at it.', 2]]),
  repair(10, 5, { title: 'Bathroom door does not close', kind: 'door', status: 'working', worker: 'Rashed Carpenter', workerPhone: '01912-400210' }, [['landlord', 'status', 'In progress', 1]]),
  repair(16, 6, { title: 'Shutter lock is stuck', kind: 'door', status: 'new' }),
  repair(7, 9, { title: 'Damp patch on the ceiling', kind: 'wall', status: 'working', worker: 'Nur Painters', details: 'It gets bigger when the flat above uses the shower.' }, [['landlord', 'status', 'In progress', 6]]),
  repair(1, 48, { title: 'Water heater not heating', kind: 'appliance', status: 'done', worker: 'Cool Care Service', cost: 3200, paidBy: 'landlord', doneAt: at(45) }, [['landlord', 'status', 'Done', 45], ['tenant', 'comment', 'Works well now, thank you.', 44]]),
  repair(5, 75, { title: 'Lift stops between floors', kind: 'lift', status: 'done', worker: 'Dhaka Lift Service', cost: 14500, paidBy: 'landlord', doneAt: at(72) }, [['landlord', 'status', 'Done', 72]]),
].map((r, i, all) => ({ ...r, ref: 100 + all.length - i }));
const made = await Repair.insertMany(repairs, { timestamps: false });

const ids = [...new Set(units.map((u) => String(u.property)))];
const costs = [];
for (let i = 11; i >= 0; i -= 1) {
  const p = addMonths(month, -i);
  const add = (day, title, kind, amount, property, extra) => {
    const date = `${p}-${String(day).padStart(2, '0')}`;
    costs.push({ account: id, title, kind, amount, property, date, day, ...(date <= now && !extra?.unpaid && { paidOn: date }), ...(extra?.vendor && { vendor: extra.vendor }), ...(extra?.repeat && i === 0 && { repeat: true }) });
  };
  add(5, 'Caretaker salary, Abdul Malek', 'staff', 14000, ids[0], { repeat: true });
  add(5, 'Caretaker salary, Nur Islam', 'staff', 12000, ids[1], { repeat: true });
  add(12, 'Common area electricity', 'utilities', between(6200, 9800), ids[0], { vendor: 'DPDC' });
  add(14, 'Water supply', 'utilities', between(4800, 7400), ids[1], { vendor: 'WASA' });
  add(26, 'Building loan instalment', 'loan', 65000, undefined, { vendor: 'City Bank', repeat: true });
  if (i % 3 === 2) add(8, 'Lift servicing', 'repair', 8500, ids[0], { vendor: 'Dhaka Lift Service' });
  if (i === 6) add(20, 'Holding tax', 'tax', 38000, undefined);
  if (i === 3) add(17, 'Repainting the stairwell', 'repair', 27000, ids[1]);
}
for (const r of made.filter((x) => x.cost)) {
  const date = r.doneAt.toISOString().slice(0, 10);
  costs.push({ account: id, title: r.title, kind: 'repair', amount: r.cost, property: r.property, repair: r._id, vendor: r.worker, date, paidOn: date });
}
await Expense.insertMany(costs);
await Notice.insertMany([
  { account: id, property: ids[0], title: 'Water off on Saturday morning', body: 'The roof tank will be cleaned on Saturday from 8 AM to 12 noon. Please store some water the night before.', createdAt: at(2), updatedAt: at(2) },
  { account: id, title: 'Paying by bKash', body: 'Please use your flat number as the reference, so your payment is confirmed quickly.', createdAt: at(20), updatedAt: at(20) },
], { timestamps: false });
await Account.updateOne({ _id: id }, { receiptSeq: receipt, repairSeq: 100 + repairs.length });

console.log(`Demo data is ready.\n  Landlord: ${LANDLORD}\n  Tenant:   ${TENANT}\n  Password: ${PASSWORD}`);
await mongoose.disconnect();
