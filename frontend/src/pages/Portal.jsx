// The tenant's side: what they owe, their receipts, their repairs and their lease.
import { Link } from 'react-router-dom';
import { ChevronRight, CircleCheckBig, Clock, HandCoins, Megaphone, Phone, Siren, Trash2, Wrench } from 'lucide-react';
import { remove } from '../lib/api';
import { useApi, useSave, useTitle } from '../lib/hooks';
import { creditOf, day, monthOf, plural, since, sum } from '../lib/format';
import { methodName, REPAIR_OPEN, stateOf } from '../lib/options';
import { useAuth } from '../context/Auth';
import { useLive } from '../context/Live';
import { ChargeState, KindIcon, place, RepairLine, Total, useMoney } from '../components/bits';
import { Sky, Tree } from '../components/Street';
import { Label } from '../components/Doors';
import { Badge, Button, Card, Empty, Failed, Loading, PageHead, useFeedback } from '../components/ui';

function usePortal() {
  const r = useApi('/portal');
  return { ...r, wait: !r.data && (r.error ? <Failed error={r.error} retry={r.reload} /> : <Loading rows={6} />) };
}
const Bill = ({ c }) => { const money = useMoney(); return <li><span className="row-main"><span className="person"><KindIcon kind={c.kind} tone="mute" /><span><b>{c.label}</b><small>{monthOf(c.period)}, due {day(c.dueDate, 'short')}{c.meter && `, meter ${c.meter.prev} to ${c.meter.current}`}</small></span></span></span><span className="row-money"><b>{money(c.amount)}</b>{c.paid > 0 && c.open && <small>{money(c.paid)} paid</small>}</span><span className="row-state"><ChargeState charge={c} /></span></li>; };

function HowToPay() {
  const { account } = useAuth();
  return account.payInfo ? <Card title="How to pay"><p className="prose">{account.payInfo}</p></Card> : null;
}

export function PortalHome() {
  useTitle('Home');
  const { user, account } = useAuth();
  const { open } = useLive();
  const money = useMoney();
  const { data, wait } = usePortal();
  if (wait) return wait;
  const { lease, charges, payments, repairs, notices, today } = data;
  const owed = charges.filter((c) => c.open).reverse();
  const late = sum(owed.filter((c) => stateOf(c, today) === 'overdue'), (c) => c.amount - c.paid);
  const total = sum(owed, (c) => c.amount - c.paid);
  const credit = creditOf(lease);
  const pending = payments.filter((p) => p.status === 'pending');
  const refused = payments.find((p) => p.status === 'rejected' && Date.now() - new Date(p.updatedAt) < 14 * 864e5);
  const active = repairs.filter((r) => REPAIR_OPEN.includes(r.status));
  return (
    <>
      <section className="hero hero-door">
        <Sky />
        <header><div><h1>{`Hello, ${user.name.split(' ')[0]}`}</h1><p>{lease ? `${place(lease)}${lease.property.area ? `, ${lease.property.area}` : ''}` : 'No home linked yet'}</p></div></header>
        <div className={`porch tint-${lease?.property.tint ?? 0}`} aria-hidden="true"><Tree size={96} /><div className="porch-wall"><span className={`door door-${late > 0 ? 'overdue' : total > 0 ? 'due' : 'paid'}`}><Label text={lease?.unit.label || ''} /></span></div><Tree size={72} /></div>
      </section>
      <section className={`balance balance-lg ${late > 0 ? 'is-late' : total > 0 ? 'is-due' : 'is-paid'}`}>
        <div><span>{total > 0 ? 'You owe' : credit > 0 ? 'Your credit' : 'You owe'}</span><strong>{money(total || credit)}</strong></div>
        <p>{late > 0 ? `${money(late)} is past its due date.` : total > 0 ? `Due ${day(owed[0].dueDate, 'weekday')}.` : credit > 0 ? 'It is used for your next bill.' : 'Everything is paid. Thank you.'}</p>
        {lease && <Button variant="primary" icon={HandCoins} onClick={() => open('claim')}>I have paid</Button>}
      </section>
      {pending.length > 0 && <p className="note icon-line"><Clock size={17} />{money(sum(pending, (p) => p.amount))} is waiting for {account.name} to confirm.</p>}
      {refused && <p className="alert-line">Your payment of {money(refused.amount)} on {day(refused.date, 'short')} was marked as not received{refused.reason ? `: ${refused.reason}` : '.'}</p>}
      <div className="page-split">
        <div className="stack-lg">
          <Card flush title="To pay" action={<Link className="more" to="/payments">All bills<ChevronRight size={16} /></Link>}>{owed.length ? <ul className="rows">{owed.map((c) => <Bill key={c._id} c={c} />)}</ul> : <Empty icon={CircleCheckBig} title="Nothing to pay" />}</Card>
          <Card flush title="Your repairs" action={<Button size="sm" icon={Wrench} onClick={() => open('repairForm')} disabled={lease?.status !== 'active'}>Ask for a repair</Button>}>{active.length ? <div className="lines-list">{active.map((r) => <RepairLine key={r._id} repair={r} hidePlace />)}</div> : <Empty icon={Wrench} title="No open repairs" text="Something broken? Send a request with photos." />}</Card>
        </div>
        <div className="stack-lg">
          {notices.length > 0 && <Card title="Notices"><ul className="notice-list">{notices.slice(0, 4).map((n) => <li key={n._id}><h3><Megaphone size={16} />{n.title}</h3><p className="prose">{n.body}</p><small>{since(n.createdAt)}</small></li>)}</ul></Card>}
          <HowToPay />
          {account.emergency && <Card title="In an emergency"><p className="icon-line emergency"><Siren size={19} />{account.emergency}</p></Card>}
        </div>
      </div>
    </>
  );
}

export function PortalMoney() {
  useTitle('Payments');
  const { open, touch } = useLive();
  const { toast, confirm } = useFeedback();
  const money = useMoney();
  const { data, wait } = usePortal();
  const undo = useSave(async (p) => {
    if (!(await confirm({ title: 'Take back this message?', text: 'Your landlord will no longer be asked to confirm it.', action: 'Take back' }))) return;
    try { await remove(`/portal/payments/${p._id}`); } catch (err) { toast(err.message, 'bad'); }
    touch();
  });
  if (wait) return wait;
  const { charges, payments, leases, tenant } = data;
  const receipt = (p) => open('receipt', { payment: { ...p, tenant, ...(({ unit, property }) => ({ unit, property }))(leases.find((l) => l._id === p.lease) || leases[0]) } });
  return (
    <>
      <PageHead title="Payments" sub={`${plural(payments.filter((p) => p.status === 'confirmed').length, 'receipt')} so far`}><Button variant="primary" icon={HandCoins} onClick={() => open('claim')} disabled={!leases.length}>I have paid</Button></PageHead>
      <div className="two-cols">
        <Card flush title="Bills">{charges.length ? <ul className="rows">{charges.map((c) => <Bill key={c._id} c={c} />)}</ul> : <Empty title="No bills yet" />}</Card>
        <div className="stack-lg">
          <Card flush title="Your payments">{payments.length ? <ul className="rows">{payments.map((p) => {
            const body = <span className="person"><KindIcon kind="rent" tone={p.status === 'confirmed' ? 'ok' : 'mute'} /><span><b>{methodName(p.method)}</b><small>{day(p.date)}{p.receiptNo && `, receipt ${p.receiptNo}`}</small></span></span>;
            return <li key={p._id}>{p.status === 'confirmed' ? <button type="button" className="row-main" onClick={() => receipt(p)}>{body}</button> : <span className="row-main">{body}</span>}<span className="row-money"><b>{money(p.amount)}</b></span>{p.status !== 'confirmed' && <Badge tone={p.status === 'pending' ? 'warn' : 'bad'}>{p.status === 'pending' ? 'Waiting' : 'Not received'}</Badge>}{p.status === 'pending' && <Button size="sm" variant="ghost" icon={Trash2} aria-label="Take back" onClick={() => undo.run(p)} />}</li>;
          })}</ul> : <Empty icon={HandCoins} title="No payments yet" />}</Card>
          <HowToPay />
        </div>
      </div>
    </>
  );
}

export function PortalRepairs() {
  useTitle('Repairs');
  const { open } = useLive();
  const { data, wait } = usePortal();
  if (wait) return wait;
  const { repairs, lease } = data;
  const list = (title, items) => items.length > 0 && <Card flush title={title}><div className="lines-list">{items.map((r) => <RepairLine key={r._id} repair={r} hidePlace />)}</div></Card>;
  return (
    <>
      <PageHead title="Repairs" sub="Send a request with photos and follow what happens."><Button variant="primary" icon={Wrench} onClick={() => open('repairForm')} disabled={lease?.status !== 'active'}>Ask for a repair</Button></PageHead>
      {!repairs.length && <div className="card"><Empty icon={Wrench} title="No repairs yet" text="When something breaks, send a request here." /></div>}
      {list('Open', repairs.filter((r) => REPAIR_OPEN.includes(r.status)))}
      {list('Closed', repairs.filter((r) => !REPAIR_OPEN.includes(r.status)))}
    </>
  );
}

export function PortalLease() {
  useTitle('My lease');
  const { account } = useAuth();
  const money = useMoney();
  const { data, wait } = usePortal();
  if (wait) return wait;
  const { lease } = data;
  if (!lease) return <><PageHead title="My lease" /><div className="card"><Empty title="No home linked yet" text={`${account.name} has not chosen your home yet.`} /></div></>;
  const p = lease.property;
  const fact = (label, value) => value && <div><dt>{label}</dt><dd>{value}</dd></div>;
  const contact = (name, role, phone) => phone && <li><span><b>{name}</b><small>{role}</small></span><a className="btn btn-plain btn-sm" href={`tel:${phone.replace(/[^\d+]/g, '')}`}><Phone size={16} /><span>{phone}</span></a></li>;
  return (
    <>
      <PageHead title="My lease" sub={place(lease)} />
      <div className="page-split">
        <Card title="Terms">
          <div className="stack">
            <dl className="facts">{fact('Moved in', day(lease.start))}{fact(lease.endedOn ? 'Moved out' : 'Lease ends', day(lease.endedOn || lease.end) || 'Open')}{fact('Rent is due on day', lease.dueDay)}{fact('Deposit held', money(lease.endedOn ? 0 : lease.deposit))}{fact('Address', [p.address, p.area].filter(Boolean).join(', '))}</dl>
            <ul className="lines"><Total label="Rent" value={money(lease.rent)} />{lease.extras.map((x) => <Total key={x.label} label={x.label} value={money(x.amount)} />)}<Total label="Every month" value={money(lease.rent + sum(lease.extras, (x) => x.amount))} strong /></ul>
            {lease.nextRent?.from && <p className="note">Rent changes to <b>{money(lease.nextRent.amount)}</b> from {monthOf(lease.nextRent.from)}.</p>}
          </div>
        </Card>
        <Card title="Contacts"><ul className="contacts">{contact(account.name, 'Landlord', account.phone)}{contact(p.caretaker, 'Caretaker', p.caretakerPhone)}</ul>{!account.phone && !p.caretakerPhone && <p className="muted">No phone numbers yet.</p>}</Card>
      </div>
    </>
  );
}
