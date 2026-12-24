import { useState } from 'react';
import { CalendarDays, Plus, Wrench } from 'lucide-react';
import { useApi, useTitle } from '../lib/hooks';
import { dayIn, plural, relativeDay } from '../lib/format';
import { REPAIR_KINDS, REPAIR_OPEN, REPAIR_STATUS } from '../lib/options';
import { useAuth } from '../context/Auth';
import { useLive } from '../context/Live';
import { KindIcon, place, RepairLine, useToday } from '../components/bits';
import { Badge, Button, Empty, Failed, Loading, PageHead, SearchField, Segmented } from '../components/ui';

function RepairCard({ r }) {
  const { account } = useAuth();
  const { open } = useLive();
  const today = useToday();
  return (
    <button type="button" className="repair-card" onClick={() => open('repair', { id: r._id })}>
      <span className="repair-top"><KindIcon kind={r.kind} of={REPAIR_KINDS} tone={r.urgent ? 'bad' : 'mute'} /><span><b>{r.title}</b><small>{place(r)}</small></span></span>
      <span className="repair-foot">{r.urgent && <Badge tone="bad">Urgent</Badge>}{r.unseen && <Badge tone="accent">New message</Badge>}{r.visitOn && r.status === 'scheduled' ? <small><CalendarDays size={14} />{relativeDay(r.visitOn, today)}</small> : <small>{relativeDay(dayIn(r.createdAt, account.timezone), today)}</small>}{r.worker && <small>{r.worker}</small>}</span>
    </button>
  );
}

export default function Repairs() {
  useTitle('Repairs');
  const { open } = useLive();
  const [q, setQ] = useState('');
  const [show, setShow] = useState('open');
  const { data, error, reload } = useApi('/repairs');
  const words = q.trim().toLowerCase();
  const list = (data || []).filter((r) => !words || `${r.title} ${r.ref} ${place(r)} ${r.tenant?.name} ${r.worker}`.toLowerCase().includes(words));
  const active = list.filter((r) => REPAIR_OPEN.includes(r.status)).sort((a, b) => b.urgent - a.urgent || a.createdAt.localeCompare(b.createdAt));
  const closed = list.filter((r) => !REPAIR_OPEN.includes(r.status));
  return (
    <>
      <PageHead title="Repairs" sub={data && `${plural(active.length, 'open request')}, ${active.filter((r) => r.urgent).length} urgent`}><Button variant="primary" icon={Plus} onClick={() => open('repairForm')}>New repair</Button></PageHead>
      <div className="toolbar"><SearchField value={q} onChange={setQ} placeholder="Problem, flat, tenant or worker" /><Segmented label="Show" value={show} onChange={setShow} options={[['open', `Open ${active.length}`], ['closed', `Closed ${closed.length}`]]} /></div>
      {!data && (error ? <Failed error={error} retry={reload} /> : <Loading />)}
      {data && show === 'open' && (active.length ? (
        <div className="board">{REPAIR_OPEN.map((s) => { const cards = active.filter((r) => r.status === s); return <section key={s} className={cards.length ? '' : 'is-bare'}><h2>{REPAIR_STATUS[s][0]}<span>{cards.length}</span></h2>{cards.map((r) => <RepairCard key={r._id} r={r} />)}{!cards.length && <p>Nothing here</p>}</section>; })}</div>
      ) : <div className="card"><Empty icon={Wrench} title={words ? 'Nothing matches' : 'Nothing to fix'} text={words ? undefined : 'Tenants with a login can send requests with photos. You can add one yourself too.'} /></div>)}
      {data && show === 'closed' && <section className="card card-flush">{closed.length ? <div className="lines-list">{closed.map((r) => <RepairLine key={r._id} repair={r} />)}</div> : <Empty icon={Wrench} title="No closed repairs" />}</section>}
    </>
  );
}
