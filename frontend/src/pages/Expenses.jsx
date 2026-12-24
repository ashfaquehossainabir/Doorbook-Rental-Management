import { useState } from 'react';
import { Download, Plus, Repeat, Wallet } from 'lucide-react';
import { patch } from '../lib/api';
import { useApi, useSave, useTitle } from '../lib/hooks';
import { addDays, day, daysIn, downloadCsv, groupBy, monthOf, relativeDay, sum } from '../lib/format';
import { EXPENSE_KINDS } from '../lib/options';
import { useLive } from '../context/Live';
import { KindIcon, MonthPicker, useMoney, useToday } from '../components/bits';
import { Badge, Button, Card, Empty, Failed, Loading, PageHead, useFeedback } from '../components/ui';
import { Bars } from '../components/Charts';

function Row({ e, unpaid }) {
  const { open, touch } = useLive();
  const { toast } = useFeedback();
  const money = useMoney();
  const today = useToday();
  const pay = useSave(async () => {
    try { await patch(`/expenses/${e._id}`, { paid: true }); } catch (err) { toast(err.message, 'bad'); return; }
    touch();
    toast('Marked as paid');
  });
  return (
    <li>
      <button type="button" className="row-main" onClick={() => open('expense', { expense: e })}><span className="person"><KindIcon kind={e.kind} of={EXPENSE_KINDS} tone="mute" /><span><b>{e.title}</b><small>{[e.property?.name || 'All properties', e.vendor].filter(Boolean).join(', ')}</small></span></span></button>
      {e.repeat && <span className="row-repeat" title="Repeats every month"><Repeat size={15} aria-label="Repeats every month" /></span>}
      <span className="row-date"><small>{unpaid ? 'Due' : 'Paid'}</small>{unpaid ? relativeDay(e.date, today) : day(e.paidOn, 'short')}</span>
      <span className="row-money"><b>{money(e.amount)}</b></span>
      {unpaid && <span className="row-state">{e.date < today ? <Badge tone="bad">Late</Badge> : e.date <= addDays(today, 3) ? <Badge tone="warn">Due soon</Badge> : <Badge>Upcoming</Badge>}</span>}
      {unpaid && <span className="row-acts"><Button size="sm" variant="soft" busy={pay.busy} onClick={pay.run}>Mark paid</Button></span>}
    </li>
  );
}

export default function Expenses() {
  useTitle('Expenses');
  const { open } = useLive();
  const money = useMoney();
  const month = useToday().slice(0, 7);
  const [period, setPeriod] = useState(month);
  const { data, error, reload } = useApi(`/expenses?from=${period}-01&to=${period}-${daysIn(period)}`);
  const unpaid = (data || []).filter((e) => !e.paidOn).sort((a, b) => a.date.localeCompare(b.date));
  const paid = (data || []).filter((e) => e.paidOn).sort((a, b) => b.paidOn.localeCompare(a.paidOn));
  const kinds = [...groupBy(paid, (e) => e.kind)].map(([k, list]) => ({ key: k, label: EXPENSE_KINDS[k][0], value: sum(list, (e) => e.amount) })).sort((a, b) => b.value - a.value);
  const save = () => downloadCsv(`expenses-${period}.csv`, ['Title', 'Type', 'Property', 'Paid to', 'Bill date', 'Paid on', 'Amount'], [...unpaid, ...paid].map((e) => [e.title, EXPENSE_KINDS[e.kind][0], e.property?.name, e.vendor, e.date, e.paidOn, e.amount]));
  return (
    <>
      <PageHead title="Expenses" sub="What you pay: salaries, repairs, tax and loans."><Button icon={Download} onClick={save} disabled={!data?.length}>Export</Button><Button variant="primary" icon={Plus} onClick={() => open('expense')}>New expense</Button></PageHead>
      {!data && (error ? <Failed error={error} retry={reload} /> : <Loading />)}
      {unpaid.length > 0 && <Card flush title="To pay" action={<b>{money(sum(unpaid, (e) => e.amount))}</b>}><ul className="rows">{unpaid.map((e) => <Row key={e._id} e={e} unpaid />)}</ul></Card>}
      {data && (
        <div className="page-split">
          <Card flush title="Paid" action={<MonthPicker value={period} max={month} onChange={setPeriod} />}>
            {paid.length ? <ul className="rows">{paid.map((e) => <Row key={e._id} e={e} />)}</ul> : <Empty icon={Wallet} title={`Nothing paid in ${monthOf(period)}`} />}
          </Card>
          <Card title="Where it went">{kinds.length ? <div className="stack"><p className="big-sum">{money(sum(paid, (e) => e.amount))}</p><Bars rows={kinds} format={money} /></div> : <p className="muted">Nothing paid this month.</p>}</Card>
        </div>
      )}
    </>
  );
}
