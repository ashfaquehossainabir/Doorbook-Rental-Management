import { useState } from 'react';
import { patch, post, remove } from '../lib/api';
import { useSave } from '../lib/hooks';
import { addDays, monthOf } from '../lib/format';
import { BILLS } from '../lib/options';
import { useLive } from '../context/Live';
import { useMoney, useToday } from './bits';
import { Button, FormError, Modal, SelectField, TextField, useFeedback } from './ui';

// One bill for one tenant, new or existing.
export default function BillForm({ charge, lease, tenant, onClose }) {
  const { touch, open } = useLive();
  const { toast, confirm } = useFeedback();
  const money = useMoney();
  const today = useToday();
  const [form, setForm] = useState({ kind: 'electricity', label: '', amount: '', period: today.slice(0, 7), dueDate: addDays(today, 7), note: '', ...charge });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const { run, busy, error } = useSave(async () => {
    const { kind, label, amount, period, dueDate, note } = form;
    await (charge ? patch(`/charges/${charge._id}`, { label, amount, dueDate, note }) : post('/charges', { lease, kind, label, amount, period, dueDate, note }));
    touch();
    toast(charge ? 'Bill saved' : 'Bill added');
    onClose();
  });
  const drop = useSave(async () => {
    if (!(await confirm({ title: `Remove ${charge.label}?`, text: charge.paid > 0 ? `${money(charge.paid)} already paid on it moves to the next oldest bill, or is kept as credit.` : 'The tenant will no longer owe this.', action: 'Remove bill' }))) return;
    await remove(`/charges/${charge._id}`);
    touch();
    toast('Bill removed');
    onClose();
  });
  return (
    <Modal title={charge ? charge.label : 'New bill'} sub={[charge?.tenant?.name || tenant?.name, charge && monthOf(charge.period)].filter(Boolean).join(', ')} onClose={onClose} onSubmit={run}
      footer={<>{charge && <Button variant="quiet-danger" busy={drop.busy} onClick={drop.run}>Remove</Button>}<span className="grow" />{charge?.open && <Button onClick={() => open('payment', { charge })}>Record payment</Button>}<Button type="submit" variant="primary" busy={busy}>{charge ? 'Save' : 'Add bill'}</Button></>}>
      <FormError>{error || drop.error}</FormError>
      <div className="form-grid">
        {!charge && <SelectField label="Type" value={form.kind} onChange={set('kind')}>{Object.entries(BILLS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</SelectField>}
        <TextField label="Name on the bill" optional={!charge} placeholder={charge ? '' : BILLS[form.kind][0]} value={form.label} onChange={set('label')} />
        <TextField label="Amount" type="number" inputMode="decimal" min="0" step="any" value={form.amount} onChange={set('amount')} />
        <TextField label="Due date" type="date" value={form.dueDate} onChange={set('dueDate')} />
      </div>
      {charge?.meter && <p className="note">Meter: {charge.meter.prev} to {charge.meter.current} is {Math.round((charge.meter.current - charge.meter.prev) * 100) / 100} units{charge.meter.rate ? ` at ${money(charge.meter.rate)} each` : '. The amount was changed by hand'}.</p>}
      <TextField label="Note" optional value={form.note || ''} onChange={set('note')} />
    </Modal>
  );
}
