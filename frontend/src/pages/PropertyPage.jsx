import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Banknote, DoorOpen, HandCoins, Pencil, Phone, PiggyBank, Plus, ReceiptText, TriangleAlert, Wrench } from 'lucide-react';
import { remove } from '../lib/api';
import { useApi, useSave, useTitle } from '../lib/hooks';
import { plural, round, sum } from '../lib/format';
import { PROPERTY_TYPES, REPAIR_OPEN } from '../lib/options';
import { useLive } from '../context/Live';
import { DoorKey, Elevation } from '../components/Doors';
import { Plot } from '../components/Street';
import { RepairLine, useMoney } from '../components/bits';
import { Button, Card, Empty, Failed, Loading, Stat, useFeedback } from '../components/ui';

export default function PropertyPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { open, touch } = useLive();
  const { confirm, toast } = useFeedback();
  const money = useMoney();
  const { data, error, reload } = useApi(`/properties/${id}`);
  useTitle(data?.property.name);
  const drop = useSave(async () => {
    if (!(await confirm({ title: `Delete ${data.property.name}?`, text: 'Its units and notices are deleted too.', action: 'Delete property' }))) return;
    try { await remove(`/properties/${id}`); } catch (err) { toast(err.message, 'bad'); return; }
    toast('Property deleted');
    navigate('/properties');
    touch();
  });
  if (!data) return error ? <Failed error={error} retry={reload} /> : <Loading rows={7} />;
  const { property: p, units, repairs, year } = data;
  const rent = sum(units, (u) => u.lease?.rent);
  const active = repairs.filter((r) => REPAIR_OPEN.includes(r.status));
  return (
    <>
      <Link to="/properties" className="back"><ArrowLeft size={16} />Properties</Link>
      <section className="card property-head">
        <Plot property={p} units={units} still />
        <div className="property-title"><div><span>{PROPERTY_TYPES[p.type][0]}</span><h1>{p.name}</h1><p>{[p.address, p.area].filter(Boolean).join(', ') || 'No address yet'}</p></div><div className="page-actions">
        <Button icon={Pencil} onClick={() => open('propertyForm', { property: p })}>Edit</Button>
        <Button icon={ReceiptText} onClick={() => open('billSheet', { property: p._id })} disabled={!units.some((u) => u.lease)}>Add bills</Button>
        <Button variant="primary" icon={Plus} onClick={() => open('unitForm', { property: p })}>New unit</Button>
        </div></div>
      </section>
      <div className="stats">
        <Stat icon={Banknote} label="Rent a month" value={money(rent)} small={`${units.filter((u) => u.lease).length} of ${units.length} let`} />
        <Stat icon={TriangleAlert} tone="bad" label="Late now" value={money(sum(units, (u) => u.overdue))} className={units.some((u) => u.overdue) ? 'text-bad' : ''} small={plural(units.filter((u) => u.state === 'overdue').length, 'home')} />
        <Stat icon={HandCoins} tone="ok" label="Received, 12 months" value={money(year.income)} small={`${money(year.costs)} spent`} />
        <Stat icon={PiggyBank} tone="info" label="Left over, 12 months" value={money(round(year.income - year.costs))} small="received minus spent" />
      </div>
      <div className="page-split">
        <Card title="Homes" action={<DoorKey units={units} />}>
          {units.length ? <Elevation units={units} property={p} /> : <Empty icon={DoorOpen} title="No units yet" text="Add the flats, rooms or shops you let here."><Button variant="primary" onClick={() => open('unitForm', { property: p })}>Add unit</Button></Empty>}
        </Card>
        <div className="stack-lg">
          <Card flush title="Repairs" action={<Button size="sm" icon={Plus} onClick={() => open('repairForm', { property: p._id })}>New</Button>}>
            {repairs.length ? <div className="lines-list">{[...active, ...repairs.filter((r) => !active.includes(r))].slice(0, 6).map((r) => <RepairLine key={r._id} repair={r} />)}</div> : <Empty icon={Wrench} title="Nothing to fix" />}
          </Card>
          {(p.caretaker || p.notes) && <Card title="Caretaker and notes"><div className="stack">{p.caretaker && <div className="caretaker"><b>{p.caretaker}</b>{p.caretakerPhone && <a className="btn btn-plain btn-sm" href={`tel:${p.caretakerPhone.replace(/[^\d+]/g, '')}`}><Phone size={16} /><span>{p.caretakerPhone}</span></a>}</div>}{p.notes && <p className="prose">{p.notes}</p>}</div></Card>}
          <Button variant="quiet-danger" busy={drop.busy} onClick={drop.run}>Delete property</Button>
        </div>
      </div>
    </>
  );
}
