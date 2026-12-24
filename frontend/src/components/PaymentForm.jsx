import { useState } from 'react';
import { post } from '../lib/api';
import { useApi, useSave } from '../lib/hooks';
import { round } from '../lib/format';
import { METHODS } from '../lib/options';
import { useLive } from '../context/Live';
import { place, useMoney, useToday } from './bits';
import { Button, FormError, Modal, SelectField, TextField, useFeedback } from './ui';

// Opened with a charge, a lease or nothing. The amount starts at what is owed.
export default function PaymentForm({ charge, lease: given, onClose }) {
  const { touch, open } = useLive();
  const { toast } = useFeedback();
  const money = useMoney();
  const today = useToday();
  const { data } = useApi('/tenants');
  const [leaseId, setLeaseId] = useState(charge?.lease || given || '');
  const [form, setForm] = useState({ amount: charge ? String(round(charge.amount - charge.paid)) : null, date: today, method: 'cash', reference: '', note: '' });
  // One line for each home: someone who moved can still owe money for the earlier one.
  const people = (data || []).flatMap((t) => t.homes.filter((h) => h.status === 'active' || h.balance > 0 || h._id === leaseId).map((h) => ({ ...h, name: t.name })));
  const who = people.find((h) => h._id === leaseId);
  const owed = who?.balance ?? 0;
  const amount = form.amount ?? (owed ? String(owed) : '');
  const extra = who ? round(Number(amount) - owed) : 0;
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const { run, busy, error } = useSave(async () => {
    if (!leaseId) throw new Error('Choose who paid.');
    const saved = await post('/payments', { ...form, amount, lease: leaseId, charge: charge?._id });
    touch();
    toast('Payment recorded');
    open('receipt', { id: saved._id });
  });
  return (
    <Modal title="Record a payment" sub={charge && `For ${charge.label}`} onClose={onClose} onSubmit={run} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={busy}>Record payment</Button></>}>
      <FormError>{error}</FormError>
      <SelectField label="Tenant" value={leaseId} disabled={Boolean(charge)} onChange={(e) => { setLeaseId(e.target.value); setForm({ ...form, amount: null }); }} hint={who && (owed ? `Owes ${money(owed)} in total.` : 'Owes nothing right now.')}>
        <option value="">{data ? 'Choose a tenant' : 'Loading tenants'}</option>
        {people.map((h) => <option key={h._id} value={h._id}>{h.name}, {place(h)}</option>)}
      </SelectField>
      <div className="form-grid">
        <TextField label="Amount" type="number" inputMode="decimal" min="0" step="any" value={amount} onChange={set('amount')} />
        <TextField label="Date" type="date" max={today} value={form.date} onChange={set('date')} />
        <SelectField label="Paid by" value={form.method} onChange={set('method')}>{Object.entries(METHODS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</SelectField>
        <TextField label="Reference" optional placeholder="Transaction ID" value={form.reference} onChange={set('reference')} />
      </div>
      <TextField label="Note" optional value={form.note} onChange={set('note')} />
      {who && extra > 0 && <p className="note">{money(extra)} is more than they owe. It is kept as credit and used for the next bill.</p>}
    </Modal>
  );
}
