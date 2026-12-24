import { useState } from 'react';
import { patch } from '../lib/api';
import { useSave } from '../lib/hooks';
import { addMonths, monthOf } from '../lib/format';
import { useLive } from '../context/Live';
import { filledLines, LineEditor, place, useMoney, useToday } from './bits';
import { Button, Field, FormError, Modal, SelectField, TextField, useFeedback } from './ui';

export default function LeaseForm({ lease, onClose }) {
  const { touch } = useLive();
  const { toast } = useFeedback();
  const money = useMoney();
  const month = useToday().slice(0, 7);
  const planned = lease.nextRent?.from ? lease.nextRent : null;
  const [form, setForm] = useState({ rent: planned?.amount ?? lease.rent, rentFrom: planned?.from ?? addMonths(month, 1), end: lease.end || '', dueDay: lease.dueDay, deposit: lease.deposit || '', extras: lease.extras });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const changed = Number(form.rent) !== lease.rent;
  const { run, busy, error } = useSave(async () => {
    await patch(`/leases/${lease._id}`, { ...form, extras: filledLines(form.extras) });
    touch();
    toast('Lease saved');
    onClose();
  });
  return (
    <Modal title="Edit lease" sub={place(lease)} onClose={onClose} onSubmit={run} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={busy}>Save</Button></>}>
      <FormError>{error}</FormError>
      <div className="form-grid">
        <TextField label="Rent a month" type="number" inputMode="decimal" min="0" value={form.rent} onChange={set('rent')} hint={changed ? `Now ${money(lease.rent)}.` : undefined} />
        {changed ? <SelectField label="New rent starts" value={form.rentFrom} onChange={set('rentFrom')}>{Array.from({ length: 13 }, (_, i) => addMonths(month, i)).map((p) => <option key={p} value={p}>{monthOf(p)}</option>)}</SelectField> : <span className="hide-phone" />}
        <TextField label="Lease ends" type="date" optional value={form.end} onChange={set('end')} />
        <SelectField label="Rent is due on day" value={form.dueDay} onChange={set('dueDay')}>{Array.from({ length: 28 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</SelectField>
        <TextField label="Deposit held" type="number" inputMode="decimal" min="0" optional value={form.deposit} onChange={set('deposit')} />
      </div>
      <Field label="Other fixed monthly charges" optional hint="Changes here start with next month's bill.">{() => <LineEditor rows={form.extras} onChange={(extras) => setForm({ ...form, extras })} add="Add a charge" placeholder="Service charge" />}</Field>
    </Modal>
  );
}
