import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, HandCoins, MessageCircle, ReceiptText } from 'lucide-react';
import { useApi, useTitle } from '../lib/hooks';
import { day, downloadCsv, groupBy, monthOf, round, sum } from '../lib/format';
import { CHARGES, stateOf } from '../lib/options';
import { reminder } from '../lib/share';
import { useAuth } from '../context/Auth';
import { useLive } from '../context/Live';
import { ChargeState, KindIcon, MonthPicker, PaidBar, Person, place, useMoney, useToday } from '../components/bits';
import { Button, Empty, Failed, Loading, PageHead, SearchField, Segmented } from '../components/ui';

// The Rent page and the Bills page: one month of what tenants owe.
export default function Charges({ group }) {
  const rent = group === 'rent';
  useTitle(rent ? 'Rent' : 'Bills');
  const { account } = useAuth();
  const { open } = useLive();
  const money = useMoney();
  const today = useToday();
  const month = today.slice(0, 7);
  const [params, setParams] = useSearchParams();
  const period = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.get('month')) ? params.get('month') : month;
  const [show, setShow] = useState('all');
  const [property, setProperty] = useState(null); // { id, name }
  const [q, setQ] = useState('');
  const everything = show === 'old';
  const { data, error, loading, reload } = useApi(everything ? `/charges?open=1&group=${group}` : `/charges?period=${period}&group=${group}`);
  const all = data || [];
  const names = new Map(all.map((c) => [c.property._id, c.property.name]));
  if (property) names.set(property.id, property.name); // stays in the list in a month without bills there
  const places = [...names];
  const words = q.trim().toLowerCase();
  const inView = all.filter((c) => (!property || c.property._id === property.id) && (!words || `${c.tenant.name} ${place(c)} ${c.label}`.toLowerCase().includes(words)));
  const state = (c) => stateOf(c, today);
  const pick = { all: () => true, old: (c) => state(c) === 'overdue', paid: (c) => !c.open, due: (c) => c.open && state(c) !== 'overdue', late: (c) => state(c) === 'overdue' };
  const list = inView.filter(pick[show]).sort((a, b) => a.property.name.localeCompare(b.property.name) || a.unit.floor - b.unit.floor || a.unit.label.localeCompare(b.unit.label, 'en', { numeric: true }) || a.period.localeCompare(b.period));
  const billed = sum(inView, (c) => c.amount);
  const collected = sum(inView, (c) => c.paid);
  const late = sum(inView.filter(pick.late), (c) => c.amount - c.paid);
  const save = () => downloadCsv(`${group}-${everything ? 'late' : period}.csv`, ['Tenant', 'Home', 'Property', 'Bill', 'Month', 'Due', 'Amount', 'Paid', 'Status'], list.map((c) => [c.tenant.name, c.unit.label, c.property.name, c.label, c.period, c.dueDate, c.amount, c.paid, state(c)]));
  const groups = [...groupBy(list, (c) => c.property.name)];
  return (
    <>
      <PageHead title={rent ? 'Rent' : 'Bills'} sub={rent ? 'Made on the 1st of every month for each lease.' : 'Electricity, gas, water and other bills for your tenants.'}>
        <Button icon={Download} onClick={save} disabled={!list.length}>Export</Button>
        {rent ? <Button variant="primary" icon={HandCoins} onClick={() => open('payment')}>Record payment</Button> : <Button variant="primary" icon={ReceiptText} onClick={() => open('billSheet', { period: period <= month ? period : month })}>Bill a property</Button>}
      </PageHead>
      <section className="card month-card">
        {everything ? <b className="month-title">Late from every month</b> : <MonthPicker value={period} max={month} onChange={(p) => setParams(p === month ? {} : { month: p }, { replace: true })} />}
        <div className="month-sums"><div><span>Billed</span><b>{money(billed)}</b></div><div><span>Collected</span><b>{money(collected)}</b></div><div><span>Late</span><b className={late ? 'text-bad' : ''}>{money(late)}</b></div><div><span>Left to collect</span><b>{money(round(billed - collected))}</b></div></div>
        <PaidBar billed={billed} collected={collected} late={late} />
      </section>
      <div className="toolbar">
        <SearchField value={q} onChange={setQ} placeholder="Tenant or flat" />
        <Segmented label="Show" value={show} onChange={setShow} options={[['all', 'All'], ['paid', 'Paid'], ['due', 'Due'], ['late', 'Late'], ['old', 'Late, all months']]} />
        {(places.length > 1 || property) && <select className="input select" aria-label="Property" value={property?.id || ''} onChange={(e) => setProperty(e.target.value ? { id: e.target.value, name: names.get(e.target.value) } : null)}><option value="">All properties</option>{places.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>}
      </div>
      <section className="card card-flush">
        {!data && (error ? <Failed error={error} retry={reload} /> : <Loading />)}
        {data && !loading && !list.length && <Empty icon={ReceiptText} title={everything && !all.length ? 'Nothing is late' : all.length ? 'Nothing here' : `No ${rent ? 'rent' : 'bills'} for ${monthOf(period)}`} text={everything && !all.length ? 'Everything billed so far is paid.' : all.length ? 'No bill matches this filter.' : rent ? 'Rent appears once a tenant has a home.' : 'Enter meter readings or split one bill between the homes.'} />}
        {groups.map(([name, items]) => (
          <section key={name} className="group">
            <h3>{name}<span>{money(sum(items, (c) => c.amount))}</span></h3>
            <ul className="rows">
              {items.map((c) => (
                <li key={c._id}>
                  {rent ? <Link to={`/tenants/${c.tenant._id}`} className="row-main"><Person name={c.tenant.name} sub={c.unit.label} /></Link> : <button type="button" className="row-main" onClick={() => open('bill', { charge: c })}><span className="person"><KindIcon kind={c.kind} /><span><b>{c.label || CHARGES[c.kind][0]}</b><small>{c.unit.label}, {c.tenant.name}</small></span></span></button>}
                  <span className="row-date"><small>{everything ? monthOf(c.period) : 'Due'}</small>{day(c.dueDate, 'short')}</span>
                  <button type="button" className="row-money" onClick={() => open('bill', { charge: c })} aria-label={`Edit ${c.label} for ${c.tenant.name}`}><b>{money(c.amount)}</b>{c.paid > 0 && c.open && <small>{money(c.paid)} paid</small>}</button>
                  <span className="row-state"><ChargeState charge={c} /></span>
                  <span className="row-acts">{c.open && <>{state(c) === 'overdue' && <a className="btn btn-ghost btn-sm btn-icon" href={reminder({ ...c, amount: round(c.amount - c.paid) }, account)} target="_blank" rel="noreferrer" title="Remind on WhatsApp" aria-label={`Remind ${c.tenant.name} on WhatsApp`}><MessageCircle size={17} /></a>}<Button size="sm" variant="soft" aria-label={`Record a payment from ${c.tenant.name}`} onClick={() => open('payment', { charge: c })}>Record</Button></>}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </section>
    </>
  );
}
