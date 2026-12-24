import { Link } from 'react-router-dom';
import { Building2, ChevronRight, Plus, Wrench } from 'lucide-react';
import { useApi, useTitle } from '../lib/hooks';
import { plural, sum } from '../lib/format';
import { PROPERTY_TYPES } from '../lib/options';
import { useLive } from '../context/Live';
import { DoorKey } from '../components/Doors';
import { PlaceLine, Plot } from '../components/Street';
import { useMoney } from '../components/bits';
import { Badge, Button, Empty, Failed, Loading, PageHead } from '../components/ui';

export default function Properties() {
  useTitle('Properties');
  const { open } = useLive();
  const money = useMoney();
  const { data, error, reload } = useApi('/properties');
  const units = (data || []).flatMap((p) => p.units);
  return (
    <>
      <PageHead title="Properties" sub={data && `${plural(data.length, 'property', 'properties')} with ${plural(units.length, 'unit')}, ${units.filter((u) => u.state === 'vacant').length} vacant`}><Button variant="primary" icon={Plus} onClick={() => open('propertyForm')}>New property</Button></PageHead>
      {!data && (error ? <Failed error={error} retry={reload} /> : <Loading />)}
      {data && !data.length && <div className="card"><Empty icon={Building2} title="No properties yet" text="Add a building, a house or a row of shops. Its units are made for you."><Button variant="primary" onClick={() => open('propertyForm')}>Add property</Button></Empty></div>}
      <div className="property-grid">
        {data?.map((p) => {
          const late = sum(p.units, (u) => u.overdue);
          return (
            <article key={p._id} className="card property">
              <Plot property={p} units={p.units} />
              <div className="property-body">
                <header><div><h2><Link to={`/properties/${p._id}`}>{p.name}<ChevronRight size={18} /></Link></h2><PlaceLine p={p} /></div><Badge>{PROPERTY_TYPES[p.type][0]}</Badge></header>
                <dl><div><dt>Let</dt><dd>{p.units.filter((u) => u.lease).length} of {p.units.length}</dd></div><div><dt>Rent a month</dt><dd>{money(sum(p.units, (u) => u.lease?.rent))}</dd></div><div><dt>Late</dt><dd className={late ? 'text-bad' : ''}>{money(late)}</dd></div></dl>
                <footer><DoorKey units={p.units} />{p.repairs > 0 && <span className="property-foot"><Wrench size={15} />{plural(p.repairs, 'open repair')}</span>}</footer>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
