// The terms of a lease, used when adding a tenant and when someone moves to another home.
import { useApi } from '../lib/hooks';
import { addMonths, daysIn, monthOf, sum } from '../lib/format';
import { filledLines, LineEditor, useMoney, useToday } from './bits';
import { Field, SelectField, Switch, TextField } from './ui';

export const newLease = (account, today, unit = '') => ({ unit, start: today, end: '', rent: null, dueDay: account.dueDay, deposit: '', prorate: true, billFrom: '', extras: [] });
// Someone who already lives here is billed from this month unless an earlier month is chosen.
const firstMonth = (l, today) => l.billFrom || [(l.start || today).slice(0, 7), today.slice(0, 7)].sort().at(-1);
export const leaseBody = (l, today) => ({ ...l, billFrom: firstMonth(l, today), end: l.end || undefined, extras: filledLines(l.extras) });

export function useVacant() {
  const { data } = useApi('/properties');
  const groups = (data || []).map((p) => ({ ...p, units: p.units.filter((u) => u.state === 'vacant') })).filter((p) => p.units.length);
  return { ready: Boolean(data), groups, find: (id) => groups.flatMap((p) => p.units).find((u) => u._id === id) };
}

export default function LeaseFields({ value, onChange, vacant }) {

  const money = useMoney();
  const today = useToday();
  const month = today.slice(0, 7);
  const set = (patch) => onChange({ ...value, ...patch });
  const start = value.start || today;
  const startMonth = start.slice(0, 7);
  const past = startMonth < month;
  const months = [];
  for (let p = month; p >= startMonth && months.length < 24; p = addMonths(p, -1)) months.push(p);
  // The first bill, worked out the same way the server does it.
  const from = firstMonth(value, today);
  const total = daysIn(from);
  const lived = from === startMonth ? total - Number(start.slice(8)) + 1 : total;
  const part = value.prorate && lived < total;
  const share = (n) => (part ? Math.round((n * lived) / total) : n);
  const first = share(Number(value.rent) || 0) + sum(value.extras, (x) => share(Number(x.amount) || 0));
  return (
    <>
      <div className="form-grid">
        <SelectField label="Home" value={value.unit} onChange={(e) => { const u = vacant.find(e.target.value); set({ unit: e.target.value, rent: u?.rent || value.rent }); }}>
          <option value="">Choose a vacant unit</option>
          {vacant.groups.map((p) => <optgroup key={p._id} label={p.name}>{p.units.map((u) => <option key={u._id} value={u._id}>{u.label}, {money(u.rent)}</option>)}</optgroup>)}
        </SelectField>
        <TextField label="Rent a month" type="number" inputMode="decimal" min="0" value={value.rent ?? ''} onChange={(e) => set({ rent: e.target.value })} />
        <TextField label="Moved in, or moves in" type="date" value={value.start} onChange={(e) => set({ start: e.target.value, billFrom: '' })} />
        <TextField label="Lease ends" type="date" optional value={value.end} onChange={(e) => set({ end: e.target.value })} />
        <SelectField label="Rent is due on day" value={value.dueDay} onChange={(e) => set({ dueDay: Number(e.target.value) })}>{Array.from({ length: 28 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</SelectField>
        <TextField label="Deposit held" type="number" inputMode="decimal" min="0" optional value={value.deposit} onChange={(e) => set({ deposit: e.target.value })} />
        {past && (
          <SelectField className="wide" label="Start billing from" value={from} onChange={(e) => set({ billFrom: e.target.value })} hint="They already live here. Choose an earlier month only if that rent is still unpaid.">
            {months.map((p) => <option key={p} value={p}>{monthOf(p)}{p === month ? ' (this month)' : ''}</option>)}
          </SelectField>
        )}
      </div>
      <Field label="Other fixed monthly charges" optional>{() => <LineEditor rows={value.extras} onChange={(extras) => set({ extras })} add="Add a charge" placeholder="Service charge" />}</Field>
      {lived < total && <Switch label="First month by the day" hint={`Bill ${lived} of ${total} days for ${monthOf(from, 'monthOnly')}.`} checked={value.prorate} onChange={(prorate) => set({ prorate })} />}
      {Number(value.rent) > 0 && <p className="note">First bill: <b>{money(first)}</b> for {monthOf(from)}. After that, a bill is made on the 1st of every month.</p>}
    </>
  );
}
