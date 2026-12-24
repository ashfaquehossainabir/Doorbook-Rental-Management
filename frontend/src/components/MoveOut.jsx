import { useState } from 'react';
import { post } from '../lib/api';
import { useSave } from '../lib/hooks';
import { daysIn, monthOf, round, sum } from '../lib/format';
import { useLive } from '../context/Live';
import { filledLines, LineEditor, place, Total, useMoney, useToday } from './bits';
import { Button, Field, FormError, Modal, Switch, TextArea, TextField, useFeedback } from './ui';

export default function MoveOut({ lease, tenant, charges, payments, onClose }) {
  const { touch } = useLive();
  const { toast } = useFeedback();
  const money = useMoney();
  const today = useToday();
  const [form, setForm] = useState({ date: today, prorateLast: false, coverUnpaid: true, deductions: [], note: '' });
  const set = (patch) => setForm({ ...form, ...patch });

  // The same sums the server does, so the landlord sees the result before saving.
  const date = form.date || today;
  const period = date.slice(0, 7);
  const days = daysIn(period);
  const firstDay = lease.start.slice(0, 7) === period ? Number(lease.start.slice(8)) : 1;
  const lived = Math.max(Number(date.slice(8)) - firstDay + 1, 0);
  const cancelled = lease.start > today; // they never moved in
  const byDay = (c) => { const part = c.label.match(/ \((\d+) of \d+ days\)$/); return Math.round((c.amount * lived) / (part ? Number(part[1]) : days)); };
  const owed = sum(charges, (c) => {
    const auto = c.key && ['rent', 'service'].includes(c.kind);
    if (auto && (cancelled || c.period > period)) return 0;
    return auto && c.period === period && form.prorateLast ? byDay(c) : c.amount;
  });
  const open = round(owed - sum(payments, (p) => p.amount));
  const unpaid = Math.max(open, 0);
  const ahead = Math.max(-open, 0);
  const taken = sum(form.deductions, (d) => Number(d.amount) || 0);
  const cover = form.coverUnpaid ? Math.max(Math.min(unpaid, round(lease.deposit - taken)), 0) : 0;
  const refund = round(lease.deposit - taken - cover + ahead);
  const still = round(unpaid - cover);

  const { run, busy, error } = useSave(async () => {
    await post(`/leases/${lease._id}/move-out`, { ...form, deductions: filledLines(form.deductions) });
    touch();
    toast(cancelled ? 'Move-in cancelled' : `${tenant.name} has moved out`);
    onClose();
  });
  return (
    <Modal title={cancelled ? 'Cancel move-in' : 'Move out'} sub={`${tenant.name}, ${place(lease)}`} onClose={onClose} onSubmit={run} footer={<><Button onClick={onClose}>{cancelled ? 'Go back' : 'Cancel'}</Button><Button type="submit" variant="danger" busy={busy}>{cancelled ? 'Cancel move-in' : 'End lease'}</Button></>}>
      <FormError>{error}</FormError>
      {cancelled ? <p className="ask-text">{tenant.name} was due to move in later. Rent billed for this lease is removed and the home is free again.</p> : <TextField label="Move-out date" type="date" min={lease.start} max={today} value={form.date} onChange={(e) => set({ date: e.target.value })} />}
      {!cancelled && lived < days && <Switch label="Last month by the day" hint={`Bill ${lived} of ${days} days for ${monthOf(period, 'monthOnly')} instead of the full month.`} checked={form.prorateLast} onChange={(prorateLast) => set({ prorateLast })} />}
      {unpaid > 0 && lease.deposit > 0 && <Switch label="Take unpaid bills from the deposit" hint={`${money(unpaid)} is unpaid.`} checked={form.coverUnpaid} onChange={(coverUnpaid) => set({ coverUnpaid })} />}
      {lease.deposit > 0 && <Field label="Other deductions" optional>{() => <LineEditor rows={form.deductions} onChange={(deductions) => set({ deductions })} add="Add a deduction" placeholder="Repainting" />}</Field>}
      <ul className="lines">
        <Total label="Deposit held" value={money(lease.deposit)} />
        {cover > 0 && <Total label="Unpaid bills" value={`−${money(cover)}`} />}
        {ahead > 0 && <Total label="Paid ahead" value={`+${money(ahead)}`} />}
        {taken > 0 && <Total label="Other deductions" value={`−${money(taken)}`} />}
        <Total label="Give back to the tenant" value={money(Math.max(refund, 0))} strong />
        {still > 0 && <Total label="Tenant still owes" value={money(still)} tone="bad" />}
      </ul>
      <TextArea label="Note" optional rows={2} value={form.note} onChange={(e) => set({ note: e.target.value })} />
    </Modal>
  );
}
