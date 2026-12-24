import { Printer } from 'lucide-react';
import { day, monthOf, round, sum } from '../lib/format';
import { methodName } from '../lib/options';
import { useAuth } from '../context/Auth';
import { place, Total, useMoney } from './bits';
import { Button, Modal } from './ui';

// Every bill and payment of one lease in date order, with the balance after each.
export default function Statement({ tenant, lease, charges, payments, onClose }) {
  const { account } = useAuth();
  const money = useMoney();
  let balance = 0;
  const back = lease.settlement?.credit || 0; // paid ahead and given back at move-out
  const rows = [
    ...charges.map((c) => ({ id: c._id, date: c.dueDate, order: 0, text: `${c.label}, ${monthOf(c.period)}`, bill: c.amount })),
    ...payments.map((p) => ({ id: p._id, date: p.date, order: 1, text: `Payment, ${methodName(p.method)}, receipt ${p.receiptNo}`, paid: p.amount })),
    ...(back > 0 ? [{ id: 'back', date: lease.endedOn, order: 2, text: 'Paid ahead, given back at move-out', bill: back }] : []),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order).map((r) => { balance = round(balance + (r.bill || 0) - (r.paid || 0)); return { ...r, balance }; });
  return (
    <Modal title="Statement" size="lg" className="paper" onClose={onClose} footer={<><Button onClick={onClose}>Close</Button><Button variant="primary" icon={Printer} onClick={() => window.print()}>Print or save as PDF</Button></>}>
      <div className="receipt-top"><div><b>{account.name}</b>{account.phone && <span>{account.phone}</span>}</div><div><b>{tenant.name}</b><span>{place(lease)}</span></div></div>
      <div className="scroll-x"><table className="table table-plain statement">
        <thead><tr><th>Date</th><th>Item</th><th className="num">Bill</th><th className="num">Paid</th><th className="num">Balance</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><td className="nowrap">{day(r.date)}</td><td>{r.text}</td><td data-label="Bill" className={`num ${r.bill ? '' : 'is-empty'}`}>{r.bill ? money(r.bill) : ''}</td><td data-label="Paid" className={`num ${r.paid ? '' : 'is-empty'}`}>{r.paid ? money(r.paid) : ''}</td><td data-label="Balance" className="num">{money(r.balance)}</td></tr>)}</tbody>
      </table></div>
      <ul className="lines"><Total label="Billed" value={money(sum(charges, (c) => c.amount))} /><Total label="Paid" value={money(sum(payments, (p) => p.amount))} />{back > 0 && <Total label="Given back" value={money(back)} />}<Total label={balance < 0 ? 'Credit' : 'Owed now'} value={money(Math.abs(balance))} strong /></ul>
    </Modal>
  );
}
