import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, HandCoins, PiggyBank, Target, Wallet } from 'lucide-react';
import { useApi, useTitle } from '../lib/hooks';
import { downloadCsv, monthOf, round, short, sum } from '../lib/format';
import { EXPENSE_KINDS } from '../lib/options';
import { useAuth } from '../context/Auth';
import { MonthPicker, useMoney, useToday } from '../components/bits';
import { Bars, PairColumns } from '../components/Charts';
import { Button, Card, Failed, Loading, PageHead, Stat } from '../components/ui';

export default function Reports() {
  useTitle('Reports');
  const { account } = useAuth();
  const money = useMoney();
  const month = useToday().slice(0, 7);
  const [period, setPeriod] = useState(month);
  const { data, error, reload } = useApi(`/reports?period=${period}`);
  if (!data) return error ? <Failed error={error} retry={reload} /> : <Loading rows={7} />;
  const { months, kinds, ages, properties, general } = data;
  const income = sum(months, (m) => m.income);
  const costs = sum(months, (m) => m.costs);
  const billed = sum(months, (m) => m.billed);
  const collected = sum(months, (m) => m.collected);
  const units = sum(properties, (p) => p.units);
  const save = () => downloadCsv(`report-${months[0].period}-to-${months.at(-1).period}.csv`, ['Month', 'Received', 'Spent', 'Left over', 'Billed', 'Collected'], months.map((m) => [m.period, m.income, m.costs, round(m.income - m.costs), m.billed, m.collected]));
  return (
    <>
      <PageHead title="Reports" sub={`${monthOf(months[0].period)} to ${monthOf(months.at(-1).period)}`}><MonthPicker value={period} max={month} onChange={setPeriod} /><Button icon={Download} onClick={save}>Export</Button></PageHead>
      <div className="stats">
        <Stat icon={HandCoins} tone="ok" label="Received" value={money(income)} small="in 12 months" />
        <Stat icon={Wallet} tone="warn" label="Spent" value={money(costs)} small="in 12 months" />
        <Stat icon={PiggyBank} label="Left over" value={money(round(income - costs))} small={income ? `${Math.round(((income - costs) / income) * 100)}% of what came in` : undefined} />
        <Stat icon={Target} tone="info" label="Collected" value={billed ? `${Math.floor((collected / billed) * 1000) / 10}%` : 'None'} small={billed ? `of ${short(billed, account.currency)} billed` : 'nothing billed yet'} />
      </div>
      <Card title="Received and spent each month">
        <PairColumns rows={months.map((m) => ({ key: m.period, label: monthOf(m.period, 'mon'), long: monthOf(m.period), a: m.income, b: m.costs }))} names={['Received', 'Spent']} format={money} axis={(n) => short(n, account.currency)} />
      </Card>
      <div className="two-cols">
        <Card title="Late money by age"><Bars tone="bad" rows={ages.map((a) => ({ key: a.label, label: a.label, value: a.amount }))} format={money} /></Card>
        <Card title="Spent by type">{kinds.length ? <Bars rows={kinds.map((k) => ({ key: k.kind, label: EXPENSE_KINDS[k.kind][0], value: k.amount }))} format={money} /> : <p className="muted">No expenses in these months.</p>}</Card>
      </div>
      <Card flush title="By property">
        <table className="table table-plain cards-on-phone">
          <thead><tr><th>Property</th><th className="num">Let now</th><th className="num">Received</th><th className="num">Spent</th><th className="num">Left over</th><th className="num">Late now</th></tr></thead>
          <tbody>
            {properties.map((p) => <tr key={p._id}><td className="cell-main"><Link to={`/properties/${p._id}`}><b>{p.name}</b></Link></td><td data-label="Let now" className="num">{p.let} of {p.units}</td><td data-label="Received" className="num">{money(p.income)}</td><td data-label="Spent" className="num">{money(p.costs)}</td><td data-label="Left over" className="num"><b>{money(round(p.income - p.costs))}</b></td><td data-label="Late now" className={`num ${p.overdue ? 'text-bad' : ''}`}>{money(p.overdue)}</td></tr>)}
            {general > 0 && <tr><td className="cell-main">Costs for all properties</td><td className="num is-empty" /><td className="num is-empty" /><td data-label="Spent" className="num">{money(general)}</td><td data-label="Left over" className="num"><b>−{money(general)}</b></td><td className="num is-empty" /></tr>}
          </tbody>
          {properties.length > 1 && <tfoot><tr><td className="cell-main"><b>Total</b></td><td data-label="Let now" className="num">{sum(properties, (p) => p.let)} of {units}</td><td data-label="Received" className="num">{money(income)}</td><td data-label="Spent" className="num">{money(costs)}</td><td data-label="Left over" className="num"><b>{money(round(income - costs))}</b></td><td data-label="Late now" className="num">{money(sum(properties, (p) => p.overdue))}</td></tr></tfoot>}
        </table>
      </Card>
    </>
  );
}
