// Every unit with who lives there and how their money stands. The "doors" on Home,
// the property cards and the property page are all drawn from this.
import Unit from '../models/Unit.js';
import Lease from '../models/Lease.js';
import Charge from '../models/Charge.js';
import { left, stateOf, sum } from './billing.js';
import { today } from './time.js';
import { groupBy } from './group.js';

export async function board(req, filter = {}) {
  const account = req.account._id;
  const now = today(req.account.timezone);
  const [units, leases, open] = await Promise.all([
    Unit.find({ account, ...filter }).lean(),
    Lease.find({ account, status: 'active', ...filter }).populate('tenant', 'name phone').lean(),
    Charge.find({ account, open: true, void: false, ...filter }).lean(),
  ]);
  const leaseOf = new Map(leases.map((l) => [String(l.unit), l]));
  const owedOf = groupBy(open, (c) => String(c.lease));
  return units
    .map((unit) => {
      const lease = leaseOf.get(String(unit._id));
      if (!lease) return { ...unit, state: unit.off ? 'off' : 'vacant' };
      const owed = owedOf.get(String(lease._id)) || [];
      const late = owed.filter((c) => stateOf(c, now) === 'overdue');
      const state = lease.start > now ? 'reserved' : late.length ? 'overdue' : owed.length ? 'due' : 'paid';
      return {
        ...unit, state, tenant: lease.tenant, balance: sum(owed, left), overdue: sum(late, left),
        lease: { _id: lease._id, start: lease.start, end: lease.end, rent: lease.rent, credit: lease.credit },
      };
    })
    .sort((a, b) => a.floor - b.floor || a.label.localeCompare(b.label, 'en', { numeric: true }));
}
