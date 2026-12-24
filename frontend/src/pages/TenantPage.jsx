import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, FileText, HandCoins, KeyRound, LogOut, MessageCircle, Pencil, Phone, Plus, UserRoundCheck, Wrench } from 'lucide-react';
import { remove } from '../lib/api';
import { useApi, useSave, useTitle } from '../lib/hooks';
import { creditOf, day, monthOf, since, sum, whatsapp } from '../lib/format';
import { methodName, REPAIR_OPEN, stateOf } from '../lib/options';
import { reminder } from '../lib/share';
import { useAuth } from '../context/Auth';
import { useLive } from '../context/Live';
import { ChargeState, KindIcon, place, RepairLine, Total, useMoney, useToday } from '../components/bits';
import { Avatar, Badge, Button, Card, Empty, Failed, Loading, Segmented, useFeedback } from '../components/ui';

const Fact = ({ label, children }) => (children ? <div><dt>{label}</dt><dd>{children}</dd></div> : null);

export default function TenantPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { account } = useAuth();
  const { open, touch } = useLive();
  const { confirm, toast } = useFeedback();
  const money = useMoney();
  const today = useToday();
  const [tab, setTab] = useState('bills');
  const [all, setAll] = useState(false);
  const [chosen, setChosen] = useState('');
  const { data, error, reload } = useApi(`/tenants/${id}`);
  useTitle(data?.tenant.name);
  const revoke = useSave(async () => {
    if (!(await confirm({ title: 'Remove their login?', text: `${data.tenant.name} can no longer sign in. You can invite them again later.`, action: 'Remove login' }))) return;
    await remove(`/tenants/${id}/login`);
    touch();
    toast('Login removed');
  });
  const drop = useSave(async () => {
    if (!(await confirm({ title: `Delete ${data.tenant.name}?`, text: 'They have no rent records, so nothing else is lost.', action: 'Delete tenant' }))) return;
    await remove(`/tenants/${id}`);
    toast('Tenant deleted');
    navigate('/tenants');
    touch();
  });
  if (!data) return error ? <Failed error={error} retry={reload} /> : <Loading rows={7} />;
  const { tenant: t, leases, repairs, login } = data;
  const active = leases.find((l) => l.status === 'active');
  const lease = leases.find((l) => l._id === chosen) || active || leases[0];
  const mine = (list) => list.filter((x) => x.lease === lease?._id);
  const charges = mine(data.charges);
  const payments = mine(data.payments);
  const confirmed = payments.filter((p) => p.status === 'confirmed');
  const late = sum(charges.filter((c) => stateOf(c, today) === 'overdue'), (c) => c.amount - c.paid);
  const credit = creditOf(lease);
  const receipt = (p) => open('receipt', { id: p._id });
  return (
    <>
      <Link to="/tenants" className="back"><ArrowLeft size={16} />Tenants</Link>
      <header className="profile">
        <Avatar name={t.name} size={64} />
        <div className="profile-name"><h1>{t.name}</h1><p>{lease ? place(lease) : 'No home yet'}{lease && !active ? `, moved out ${day(lease.endedOn)}` : ''}</p></div>
        <div className="page-actions">
          <a className="btn btn-plain" href={`tel:${t.phone.replace(/[^\d+]/g, '')}`}><Phone size={17} /><span>Call</span></a>
          <a className="btn btn-plain" href={late > 0 ? reminder({ tenant: t, unit: lease.unit, property: lease.property, amount: late }, account) : whatsapp(t.phone, '', account)} target="_blank" rel="noreferrer"><MessageCircle size={17} /><span>{late > 0 ? 'Remind' : 'WhatsApp'}</span></a>
          <Button icon={Pencil} onClick={() => open('tenantForm', { tenant: t })}>Edit</Button>
          {lease && (lease === active || lease.balance > 0) && <Button variant="primary" icon={HandCoins} onClick={() => open('payment', { lease: lease._id })}>Record payment</Button>}
        </div>
      </header>
      {!active && <div className="note note-act"><span>{leases.length ? `${t.name} has moved out.` : `${t.name} has no home yet.`}</span><Button size="sm" variant="soft" onClick={() => open('moveIn', { tenant: t })}>Choose a home</Button>{!leases.length && <Button size="sm" variant="quiet-danger" onClick={drop.run}>Delete tenant</Button>}</div>}
      <div className="page-split">
        <div className="stack-lg">
          {lease && (
            <section className={`balance ${late > 0 ? 'is-late' : lease.balance > 0 ? 'is-due' : 'is-paid'}`}>
              <div><span>{lease.balance > 0 ? 'Owes' : credit > 0 ? 'Credit' : 'Balance'}</span><strong>{money(lease.balance || credit)}</strong></div>
              <p>{late > 0 ? (late >= lease.balance ? 'All of it is late.' : `${money(late)} of this is late.`) : lease.balance > 0 ? `Next due ${day(charges.filter((c) => c.open).at(-1)?.dueDate, 'weekday')}.` : credit > 0 ? (lease.status === 'active' ? 'Paid ahead. It is used for the next bill.' : 'Paid ahead.') : 'Everything is paid.'}</p>
              <Button size="sm" icon={FileText} onClick={() => open('statement', { tenant: t, lease, charges, payments: confirmed })}>Statement</Button>
            </section>
          )}
          <section className="card card-flush">
            <header className="card-head"><Segmented label="Records" value={tab} onChange={setTab} options={[['bills', 'Rent and bills'], ['payments', 'Payments'], ['repairs', `Repairs ${repairs.length}`]]} />{tab === 'bills' && active && lease === active && <Button size="sm" icon={Plus} onClick={() => open('bill', { lease: lease._id, tenant: t })}>New bill</Button>}{tab === 'repairs' && active && <Button size="sm" icon={Plus} onClick={() => open('repairForm', { property: active.property._id, unit: active.unit._id })}>New repair</Button>}</header>
            {tab === 'bills' && (charges.length ? <ul className="rows">{charges.slice(0, all ? undefined : 12).map((c) => (
              <li key={c._id}><button type="button" className="row-main" onClick={() => open('bill', { charge: { ...c, tenant: t } })}><span className="person"><KindIcon kind={c.kind} tone="mute" /><span><b>{c.label}</b><small>{monthOf(c.period)}, due {day(c.dueDate, 'short')}</small></span></span></button><span className="row-money"><b>{money(c.amount)}</b>{c.paid > 0 && c.open && <small>{money(c.paid)} paid</small>}</span><span className="row-state"><ChargeState charge={c} /></span></li>
            ))}{charges.length > 12 && !all && <li><Button size="sm" variant="ghost" onClick={() => setAll(true)}>Show all {charges.length} bills</Button></li>}</ul> : <Empty title="No bills yet" text="Rent is billed on the 1st of each month." />)}
            {tab === 'payments' && (payments.length ? <ul className="rows">{payments.map((p) => (
              <li key={p._id}><button type="button" className="row-main" onClick={() => (p.status === 'confirmed' ? receipt(p) : navigate('/payments'))}><span className="person"><KindIcon kind="rent" tone={p.status === 'confirmed' ? 'ok' : 'mute'} /><span><b>{methodName(p.method)}{p.reference && `, ${p.reference}`}</b><small>{day(p.date)}{p.receiptNo && `, receipt ${p.receiptNo}`}</small></span></span></button><span className="row-money"><b>{money(p.amount)}</b></span>{p.status !== 'confirmed' && <Badge tone={p.status === 'pending' ? 'warn' : 'bad'}>{p.status === 'pending' ? 'To confirm' : 'Not received'}</Badge>}</li>
            ))}</ul> : <Empty title="No payments yet" />)}
            {tab === 'repairs' && (repairs.length ? <div className="lines-list">{[...repairs.filter((r) => REPAIR_OPEN.includes(r.status)), ...repairs.filter((r) => !REPAIR_OPEN.includes(r.status))].map((r) => <RepairLine key={r._id} repair={r} />)}</div> : <Empty icon={Wrench} title="No repairs" />)}
          </section>
        </div>
        <div className="stack-lg">
          {lease && (
            <Card title="Lease" action={lease.status === 'active' && <Button size="sm" onClick={() => open('leaseForm', { lease })}>Edit</Button>}>
              <div className="stack">
                {leases.length > 1 && <select className="input select" aria-label="Lease" value={lease._id} onChange={(e) => setChosen(e.target.value)}>{leases.map((l) => <option key={l._id} value={l._id}>{place(l)}, from {day(l.start)}</option>)}</select>}
                <dl className="facts facts-two">
                  <Fact label="Rent a month">{money(lease.rent)}</Fact>
                  <Fact label="Due on day">{lease.dueDay}</Fact>
                  <Fact label="Moved in">{day(lease.start)}</Fact>
                  <Fact label={lease.status === 'ended' ? 'Moved out' : 'Lease ends'}>{day(lease.endedOn || lease.end) || 'Open'}</Fact>
                  <Fact label="Deposit held">{money(lease.status === 'ended' ? 0 : lease.deposit)}</Fact>
                  {lease.extras.map((x) => <Fact key={x.label} label={x.label}>{money(x.amount)}</Fact>)}
                </dl>
                {lease.nextRent?.from && <p className="note">Rent changes to <b>{money(lease.nextRent.amount)}</b> from {monthOf(lease.nextRent.from)}.</p>}
                {lease.settlement && <><h3>Deposit settlement</h3><ul className="lines"><Total label="Deposit" value={money(lease.deposit)} />{lease.settlement.unpaid > 0 && <Total label="Unpaid bills" value={`−${money(lease.settlement.unpaid)}`} />}{lease.settlement.deductions?.map((d, i) => <Total key={i} label={d.label} value={`−${money(d.amount)}`} />)}{lease.settlement.credit > 0 && <Total label="Paid ahead" value={`+${money(lease.settlement.credit)}`} />}<Total label="Given back" value={money(lease.settlement.refund)} strong /></ul></>}
                {lease.status === 'active' && <Button icon={LogOut} onClick={() => open('moveOut', { lease, tenant: t, charges, payments: confirmed })}>{lease.start > today ? 'Cancel move-in' : 'Move out'}</Button>}
              </div>
            </Card>
          )}
          <Card title="Tenant login">
            {login ? <div className="stack"><p className="icon-line"><UserRoundCheck size={18} className="ok-icon" />{login.email}</p><p className="field-hint">{login.lastLoginAt ? `Last signed in ${since(login.lastLoginAt).toLowerCase()}.` : 'Joined, not signed in since.'}</p><Button size="sm" variant="quiet-danger" busy={revoke.busy} onClick={revoke.run}>Remove login</Button></div>
              : <div className="stack"><p className="ask-text">Let {t.name.split(' ')[0]} see bills and receipts, report payments and ask for repairs.</p><Button icon={KeyRound} variant="soft" onClick={() => open('invite', { tenant: t })}>Invite tenant</Button></div>}
          </Card>
          <Card title="Details">
            <dl className="facts facts-two">
              <Fact label="Phone">{t.phone}</Fact><Fact label="Email">{t.email}</Fact><Fact label="Work">{t.occupation}</Fact><Fact label="National ID">{t.idNumber}</Fact><Fact label="People living there">{t.people}</Fact>
              <Fact label="Emergency contact">{[t.emergencyName, t.emergencyPhone].filter(Boolean).join(', ')}</Fact><Fact label="Permanent address">{t.permanentAddress}</Fact>
            </dl>
            {t.notes && <p className="note prose">{t.notes}</p>}
          </Card>
        </div>
      </div>
    </>
  );
}
