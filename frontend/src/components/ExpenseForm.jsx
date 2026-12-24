import { useState } from 'react';
import { patch, post, remove } from '../lib/api';
import { useApi, useSave } from '../lib/hooks';
import { EXPENSE_KINDS } from '../lib/options';
import { useLive } from '../context/Live';
import { useToday } from './bits';
import { Button, FormError, Modal, SelectField, Switch, TextArea, TextField, useFeedback } from './ui';

export default function ExpenseForm({ expense, property = '', onClose }) {
  const { touch } = useLive();
  const { toast, confirm } = useFeedback();
  const today = useToday();
  const { data: properties } = useApi('/properties');
  const [form, setForm] = useState({
    title: '', kind: 'utilities', amount: '', date: today, vendor: '', note: '', repeat: false, ...expense,
    property: expense?.property?._id || expense?.property || property, paid: expense ? Boolean(expense.paidOn) : true, paidOn: expense?.paidOn || today,
  });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const { run, busy, error } = useSave(async () => {
    const { title, kind, amount, date, vendor, note, repeat, paid, paidOn } = form;
    const body = { title, kind, amount, date, vendor, note, repeat, paid, paidOn, property: form.property || null };
    await (expense ? patch(`/expenses/${expense._id}`, body) : post('/expenses', body));
    touch();
    toast(expense ? 'Expense saved' : 'Expense added');
    onClose();
  });
  const drop = useSave(async () => {
    if (!(await confirm({ title: `Delete ${expense.title}?`, text: expense.repeat ? 'It will also stop repeating every month.' : 'It will no longer count in your reports.', action: 'Delete expense' }))) return;
    await remove(`/expenses/${expense._id}`);
    touch();
    toast('Expense deleted');
    onClose();
  });
  return (
    <Modal title={expense ? 'Edit expense' : 'New expense'} sub={expense?.repair ? 'This cost comes from a repair. Change the amount there.' : undefined} onClose={onClose} onSubmit={run}
      footer={<>{expense && !expense.repair && <Button variant="quiet-danger" busy={drop.busy} onClick={drop.run}>Delete</Button>}<span className="grow" /><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={busy}>{expense ? 'Save' : 'Add expense'}</Button></>}>
      <FormError>{error || drop.error}</FormError>
      <div className="form-grid">
        <TextField className="wide" label="What for" placeholder="Common area electricity" value={form.title} onChange={set('title')} />
        <TextField label="Amount" type="number" inputMode="decimal" min="0" step="any" disabled={Boolean(expense?.repair)} value={form.amount} onChange={set('amount')} />
        <SelectField label="Type" value={form.kind} onChange={set('kind')}>{Object.entries(EXPENSE_KINDS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</SelectField>
        <SelectField label="Property" value={form.property || ''} onChange={set('property')}><option value="">All properties</option>{properties?.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</SelectField>
        <TextField label="Paid to" optional value={form.vendor || ''} onChange={set('vendor')} />
        <TextField label={form.paid ? 'Bill date' : 'Due date'} type="date" value={form.date} onChange={set('date')} />
        {form.paid && <TextField label="Paid on" type="date" max={today} value={form.paidOn} onChange={set('paidOn')} />}
      </div>
      <Switch label="Paid" hint="Unpaid bills show in your notifications three days before they are due." checked={form.paid} onChange={(paid) => setForm({ ...form, paid })} />
      <Switch label="Repeat every month" hint="A new unpaid bill is made each month, for example a caretaker's salary." checked={form.repeat} onChange={(repeat) => setForm({ ...form, repeat })} />
      <TextArea label="Note" optional rows={2} value={form.note || ''} onChange={set('note')} />
    </Modal>
  );
}
