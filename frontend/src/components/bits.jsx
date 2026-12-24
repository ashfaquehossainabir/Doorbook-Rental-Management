// Small pieces shared by several pages.
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/Auth';
import { useLive } from '../context/Live';
import { addMonths, dayIn, monthOf, money, dayWords, todayIn } from '../lib/format';
import { CHARGE_STATES, CHARGES, REPAIR_KINDS, REPAIR_STATUS, stateOf } from '../lib/options';
import { Avatar, Badge, Button, cx } from './ui';

export const useToday = () => todayIn(useAuth().account.timezone);
export const useMoney = () => { const { account } = useAuth(); return (n) => money(n, account.currency); };

export const Person = ({ name, sub, size = 38 }) => <span className="person"><Avatar name={name} size={size} /><span><b>{name}</b>{sub && <small>{sub}</small>}</span></span>;
export const place = (x) => [x.unit?.label, x.property?.name].filter(Boolean).join(', ');

export function ChargeState({ charge }) {
  const [label, tone] = CHARGE_STATES[stateOf(charge, useToday())];
  return <Badge tone={tone}>{label}</Badge>;
}
export const RepairState = ({ status }) => <Badge tone={REPAIR_STATUS[status][1]}>{REPAIR_STATUS[status][0]}</Badge>;
export const KindIcon = ({ kind, of = CHARGES, tone = 'accent' }) => { const Icon = (of[kind] || of.other)[1]; return <i className={`kind tone-${tone}`}><Icon size={17} /></i>; };

export function MonthPicker({ value, onChange, max }) {
  return (
    <div className="month-picker" role="group" aria-label="Month">
      <Button variant="ghost" size="sm" icon={ChevronLeft} aria-label="Previous month" onClick={() => onChange(addMonths(value, -1))} />
      <b aria-live="polite">{monthOf(value)}</b>
      <Button variant="ghost" size="sm" icon={ChevronRight} aria-label="Next month" disabled={Boolean(max) && value >= max} onClick={() => onChange(addMonths(value, 1))} />
    </div>
  );
}

// Split bar: paid, still to come and late, in proportion.
export function PaidBar({ billed, collected, late }) {
  const part = (n) => `${billed > 0 ? (Math.max(n, 0) / billed) * 100 : 0}%`;
  return <div className="paid-bar" role="img" aria-label={billed > 0 ? `${Math.round((collected / billed) * 100)}% collected` : 'Nothing billed'}><i className="is-paid" style={{ width: part(collected) }} /><i className="is-late" style={{ width: part(late) }} /></div>;
}

export function RepairLine({ repair, hidePlace }) {
  const { open } = useLive();
  const { account, isTenant } = useAuth();
  const today = useToday();
  return (
    <button type="button" className="line" onClick={() => open('repair', { id: repair._id })}>
      <KindIcon kind={repair.kind} of={REPAIR_KINDS} tone={repair.urgent && !['done', 'cancelled'].includes(repair.status) ? 'bad' : 'mute'} />
      <span className="line-text">
        <b>{repair.title}</b>
        <small>{[!hidePlace && place(repair), repair.status === 'scheduled' && repair.visitOn ? `visit ${dayWords(repair.visitOn, today)}` : dayWords(dayIn(repair.createdAt, account.timezone), today)].filter(Boolean).join(', ')}</small>
      </span>
      {repair.urgent && !['done', 'cancelled'].includes(repair.status) && <Badge tone="bad">Urgent</Badge>}
      {isTenant && repair.unseenTenant && <Badge tone="accent">News</Badge>}
      <RepairState status={repair.status} />
    </button>
  );
}

// Rows of a name and an amount: monthly charges on a lease, deductions at move-out.
export function LineEditor({ rows, onChange, add, placeholder }) {
  const set = (i, key, value) => onChange(rows.map((r, n) => (n === i ? { ...r, [key]: value } : r)));
  return (
    <div className="line-editor">
      {rows.map((r, i) => (
        <div key={i}>
          <input className="input" aria-label="Name" placeholder={placeholder} value={r.label} onChange={(e) => set(i, 'label', e.target.value)} />
          <input className="input" aria-label="Amount" type="number" inputMode="decimal" min="0" step="any" placeholder="Amount" value={r.amount} onChange={(e) => set(i, 'amount', e.target.value)} />
          <Button variant="ghost" icon={Trash2} aria-label="Remove line" onClick={() => onChange(rows.filter((_, n) => n !== i))} />
        </div>
      ))}
      <Button size="sm" icon={Plus} onClick={() => onChange([...rows, { label: '', amount: '' }])}>{add}</Button>
    </div>
  );
}
export const filledLines = (rows) => rows.filter((r) => r.label.trim() || r.amount !== '');

export const Total = ({ label, value, tone, strong }) => <li className={cx(strong && 'lines-total', tone && `text-${tone}`)}><span>{label}</span><b>{value}</b></li>;
