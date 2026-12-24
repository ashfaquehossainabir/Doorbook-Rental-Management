import { Link } from 'react-router-dom';
import { Building2, CalendarClock, ChevronRight, CircleCheckBig, Clock, HandCoins, KeyRound, MessageCircle, TriangleAlert, UserPlus, Wallet, Wrench } from 'lucide-react';
import { useApi, useTitle } from '../lib/hooks';
import { day, monthOf, dayWords, plural } from '../lib/format';
import { methodName } from '../lib/options';
import { reminder } from '../lib/share';
import { useAuth } from '../context/Auth';
import { useLive } from '../context/Live';
import { DoorKey, UnitChip } from '../components/Doors';
import { PaidBar, Person, place, RepairLine, useMoney } from '../components/bits';
import { Button, Card, Empty, Failed, Loading, PageHead, Stat } from '../components/ui';

const More = ({ to, children = 'All' }) => <Link className="more" to={to}>{children}<ChevronRight size={16} /></Link>;

function Start({ hasHomes }) {
  const { open } = useLive();
  const steps = [
    [Building2, 'Add your first property', 'Say how many floors and flats it has and the units are made for you.', <Button variant={hasHomes ? 'plain' : 'primary'} onClick={() => open('propertyForm')}>Add property</Button>, hasHomes],
    [UserPlus, 'Add your tenants', 'Choose their home, rent and due day. The rent is then billed every month.', <Button variant={hasHomes ? 'primary' : 'plain'} disabled={!hasHomes} onClick={() => open('tenantForm')}>Add tenant</Button>, false],
    [HandCoins, 'Record payments as they come in', 'Each one gets a numbered receipt, and the home on this page turns green.', null, false],
  ];
  return <Card title="Set up your homes"><ol className="start">{steps.map(([Icon, title, text, action, done]) => <li key={title} className={done ? 'is-done' : ''}><i className={`kind tone-${done ? 'ok' : 'accent'}`}>{done ? <CircleCheckBig size={18} /> : <Icon size={18} />}</i><div><b>{title}</b><p>{text}</p></div>{!done && action}</li>)}</ol></Card>;
}

function HomesRow({ property }) {
  const money = useMoney();
  const { units } = property;
  const late = units.reduce((sum, u) => sum + (u.overdue || 0), 0);
  return (
    <li>
      <div><Link to={`/properties/${property._id}`}>{property.name}</Link><small>{units.filter((u) => u.tenant).length} of {units.length} let</small></div>
      <div className="chips">{units.map((u) => <UnitChip key={u._id} unit={u} property={property} />)}</div>
      {late > 0 && <span className="homes-late">{money(late)} late</span>}
    </li>
  );
}

export default function Home() {
  useTitle('Home');
  const { user, account } = useAuth();
  const { open } = useLive();
  const money = useMoney();
  const { data, error, reload } = useApi('/home');
  if (!data) return error ? <Failed error={error} retry={reload} /> : <Loading rows={7} />;
  const { month, properties, behind, repairs, ending, payments, totals, today } = data;
  const units = properties.flatMap((p) => p.units);
  const coming = Math.max(Math.round((month.billed - month.collected - month.late) * 100) / 100, 0);
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: account.timezone }).format(new Date()));
  const hello = `Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, ${user.name.split(' ')[0]}`;
  const empty = totals.let === 0 && !payments.length;
  return (
    <>
      {empty ? <><PageHead title={hello} sub={day(today, 'long')} /><Start hasHomes={totals.units > 0} /></> : (
        <>
          <PageHead title={hello} sub={day(today, 'long')}>
            <Button icon={UserPlus} onClick={() => open('tenantForm')}>New tenant</Button>
            <Button variant="primary" icon={HandCoins} onClick={() => open('payment')}>Record payment</Button>
          </PageHead>
          <section className="money">
            <div className="money-main">
              <div><span>{monthOf(today.slice(0, 7), 'monthOnly')} rent and bills collected</span><em>{month.billed > 0 ? `${Math.floor((month.collected / month.billed) * 100)}%` : ''}</em></div>
              <strong>{money(month.collected)}<small>of {money(month.billed)}</small></strong>
              <PaidBar {...month} />
            </div>
            <Stat icon={TriangleAlert} tone="bad" label="Late in total" value={money(totals.owed)} small={`${money(month.late)} from this month`} />
            <Stat icon={Clock} tone="warn" label="Not due yet" value={money(coming)} small="this month" />
            <Stat icon={Wallet} tone="info" label="You spent" value={money(month.spent)} small="this month" />
          </section>
          <Card flush title="Your homes" action={<DoorKey units={units} />}>
            <ul className="homes">{properties.map((p) => <HomesRow key={p._id} property={p} />)}</ul>
          </Card>
        </>
      )}
      <div className="two-cols">
        <Card flush title="Behind on payment" action={behind.length > 0 && <More to="/rent" />}>
          {behind.length ? <ul className="rows">{behind.slice(0, 6).map((b) => (
            <li key={b.lease}>
              <Link to={`/tenants/${b.tenant._id}`} className="row-main"><Person name={b.tenant.name} sub={place(b)} /></Link>
              <span className="row-money"><b>{money(b.amount)}</b><small>since {day(b.since, 'short')}</small></span>
              <span className="row-acts"><a className="btn btn-plain btn-sm" href={reminder(b, account)} target="_blank" rel="noreferrer" aria-label={`Remind ${b.tenant.name} on WhatsApp`}><MessageCircle size={16} /><span>Remind</span></a><Button size="sm" variant="soft" aria-label={`Record a payment from ${b.tenant.name}`} onClick={() => open('payment', { lease: b.lease })}>Record</Button></span>
            </li>
          ))}</ul> : <Empty icon={CircleCheckBig} title="Nobody is behind" text="Every bill that is due has been paid." />}
        </Card>
        <Card flush title="Open repairs" action={repairs.length > 0 && <More to="/repairs" />}>
          {repairs.length ? <div className="lines-list">{repairs.slice(0, 5).map((r) => <RepairLine key={r._id} repair={r} />)}</div> : <Empty icon={Wrench} title="Nothing to fix" text="Requests from tenants show up here." />}
        </Card>
        <Card flush title="Latest payments" action={payments.length > 0 && <More to="/payments" />}>
          {payments.length ? <ul className="rows">{payments.slice(0, 5).map((p) => <li key={p._id}><button type="button" className="row-main" onClick={() => open('receipt', { id: p._id })}><Person name={p.tenant.name} sub={place(p)} /></button><span className="row-money"><b>{money(p.amount)}</b><small>{methodName(p.method)}, {dayWords(p.date, today)}</small></span></li>)}</ul> : <Empty icon={HandCoins} title="No payments yet" text="They are listed here as you record them." />}
        </Card>
        <Card flush title="Leases ending in 60 days">
          {ending.length ? <ul className="rows">{ending.map((l) => <li key={l._id}><Link to={`/tenants/${l.tenant._id}`} className="row-main"><Person name={l.tenant.name} sub={place(l)} /></Link><span className="row-money"><b>{day(l.end, 'short')}</b><small>{money(l.rent)} a month</small></span></li>)}</ul> : <Empty icon={units.length ? CalendarClock : KeyRound} title="None ending soon" text="Leases with an end date show up here two months before." />}
        </Card>
      </div>
    </>
  );
}
