import { useState } from 'react';
import { Check, Download, HandCoins, X } from 'lucide-react';
import { post } from '../lib/api';
import { useApi, useSave, useTitle } from '../lib/hooks';
import { day, daysIn, downloadCsv, monthOf, plural, sum } from '../lib/format';
import { methodName } from '../lib/options';
import { useLive } from '../context/Live';
import { MonthPicker, Person, place, useMoney, useToday } from '../components/bits';
import { Button, Card, Empty, Failed, FormError, Loading, Modal, PageHead, SearchField, TextField, useFeedback } from '../components/ui';

function Claim({ claim }) {
  const { touch } = useLive();
  const { toast } = useFeedback();
  const money = useMoney();
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState('');
  const yes = useSave(async () => { await post(`/payments/${claim._id}/confirm`); touch(); toast('Payment confirmed'); });
  const no = useSave(async () => { await post(`/payments/${claim._id}/reject`, { reason }); setRefusing(false); touch(); toast('Tenant will see that it was not received'); });
  return (
    <li>
      <span className="row-main"><Person name={claim.tenant.name} sub={place(claim)} /></span>
      <span className="row-date"><small>{methodName(claim.method)}, {day(claim.date, 'short')}</small>{claim.reference || 'No reference'}{claim.note && <small>{claim.note}</small>}</span>
      <span className="row-money"><b>{money(claim.amount)}</b></span>
      <span className="row-acts"><Button size="sm" icon={X} onClick={() => setRefusing(true)}>Not received</Button><Button size="sm" variant="primary" icon={Check} busy={yes.busy} onClick={yes.run}>Confirm</Button></span>
      {yes.error && <FormError>{yes.error}</FormError>}
      {refusing && <Modal title="Payment not received" size="sm" onClose={() => setRefusing(false)} onSubmit={no.run} footer={<><Button onClick={() => setRefusing(false)}>Go back</Button><Button type="submit" variant="danger" busy={no.busy}>Mark not received</Button></>}><FormError>{no.error}</FormError><TextField label="Reason for the tenant" optional placeholder="The transaction ID was not found" value={reason} onChange={(e) => setReason(e.target.value)} /></Modal>}
    </li>
  );
}

export default function Payments() {
  useTitle('Payments');
  const { open } = useLive();
  const money = useMoney();
  const month = useToday().slice(0, 7);
  const [period, setPeriod] = useState(month);
  const [q, setQ] = useState('');
  const { data: claims } = useApi('/payments?status=pending');
  const { data, error, reload } = useApi(`/payments?from=${period}-01&to=${period}-${daysIn(period)}`);
  const words = q.trim().toLowerCase();
  const list = (data || []).filter((p) => !words || `${p.tenant.name} ${place(p)} ${p.reference} ${p.receiptNo}`.toLowerCase().includes(words));
  const save = () => downloadCsv(`payments-${period}.csv`, ['Receipt', 'Date', 'Tenant', 'Home', 'Property', 'Paid by', 'Reference', 'Amount'], list.map((p) => [p.receiptNo, p.date, p.tenant.name, p.unit.label, p.property.name, methodName(p.method), p.reference, p.amount]));
  return (
    <>
      <PageHead title="Payments" sub="Every payment has a numbered receipt."><Button icon={Download} onClick={save} disabled={!list.length}>Export</Button><Button variant="primary" icon={HandCoins} onClick={() => open('payment')}>Record payment</Button></PageHead>
      {claims?.length > 0 && <Card flush title={`${plural(claims.length, 'payment')} to confirm`} className="card-claims"><ul className="rows rows-claims">{claims.map((c) => <Claim key={c._id} claim={c} />)}</ul></Card>}
      <div className="toolbar"><MonthPicker value={period} max={month} onChange={setPeriod} /><SearchField value={q} onChange={setQ} placeholder="Tenant, flat or receipt" />{data && <p className="toolbar-sum">Received <b>{money(sum(list.filter((p) => p.method !== 'deposit'), (p) => p.amount))}</b></p>}</div>
      <section className="card card-flush">
        {!data && (error ? <Failed error={error} retry={reload} /> : <Loading />)}
        {data && !list.length && <Empty icon={HandCoins} title={data.length ? 'Nothing matches' : `No payments in ${monthOf(period)}`} />}
        {list.length > 0 && (
          <table className="table cards-on-phone">
            <thead><tr><th>Tenant</th><th>Date</th><th>Paid by</th><th>Reference</th><th>Receipt</th><th className="num">Amount</th></tr></thead>
            <tbody>{list.map((p) => (
              <tr key={p._id} onClick={() => open('receipt', { id: p._id })}>
                <td className="cell-main"><button type="button" onClick={(e) => { e.stopPropagation(); open('receipt', { id: p._id }); }}><Person name={p.tenant.name} sub={place(p)} /></button></td>
                <td data-label="Date" className="nowrap">{day(p.date)}</td><td data-label="Paid by">{methodName(p.method)}</td><td data-label="Reference" className={p.reference ? '' : 'is-empty'}>{p.reference}</td><td data-label="Receipt">{p.receiptNo}</td><td data-label="Amount" className="num"><b>{money(p.amount)}</b></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>
    </>
  );
}
