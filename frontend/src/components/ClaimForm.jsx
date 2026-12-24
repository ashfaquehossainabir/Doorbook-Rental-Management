import { useState } from 'react';
import { post } from '../lib/api';
import { useApi, useSave } from '../lib/hooks';
import { METHODS } from '../lib/options';
import { useAuth } from '../context/Auth';
import { useLive } from '../context/Live';
import { place, useMoney, useToday } from './bits';
import { Button, FormError, Modal, SelectField, TextField, useFeedback } from './ui';

// A tenant saying "I have paid".
export default function ClaimForm({ onClose }) {
  const { account } = useAuth();
  const { touch } = useLive();
  const { toast } = useFeedback();
  const today = useToday();
  const { data } = useApi('/portal');
  const money = useMoney();
  const [form, setForm] = useState({ lease: '', amount: null, date: today, method: 'bkash', reference: '', note: '' });
  // Usually one home. Someone who moved can still owe money for the earlier one.
  const homes = (data?.leases || []).filter((l) => l._id === data.lease?._id || l.balance > 0);
  const home = homes.find((l) => l._id === form.lease) || homes.find((l) => l.balance > 0) || homes[0];
  const amount = form.amount ?? (home?.balance ? String(home.balance) : '');
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const { run, busy, error } = useSave(async () => {
    await post('/portal/payments', { ...form, lease: home?._id, amount });
    touch();
    toast('Sent. Your landlord will confirm it.');
    onClose();
  });
  return (
    <Modal title="I have paid" sub={`${account.name} checks it, then you get a receipt.`} onClose={onClose} onSubmit={run} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={busy}>Send</Button></>}>
      <FormError>{error}</FormError>
      {homes.length > 1 && <SelectField label="For" value={home._id} onChange={(e) => setForm({ ...form, lease: e.target.value, amount: null })}>{homes.map((l) => <option key={l._id} value={l._id}>{place(l)}, {l.balance > 0 ? `${money(l.balance)} unpaid` : 'nothing unpaid'}</option>)}</SelectField>}
      <div className="form-grid">
        <TextField label="Amount" type="number" inputMode="decimal" min="0" step="any" value={amount} onChange={set('amount')} />
        <TextField label="Date" type="date" max={today} value={form.date} onChange={set('date')} />
        <SelectField label="Paid by" value={form.method} onChange={set('method')}>{Object.entries(METHODS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</SelectField>
        <TextField label="Transaction ID" optional value={form.reference} onChange={set('reference')} />
      </div>
      <TextField label="Note" optional value={form.note} onChange={set('note')} />
    </Modal>
  );
}
