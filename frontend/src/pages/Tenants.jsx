import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, UserPlus, Users } from 'lucide-react';
import { useApi, useDebounced, useTitle } from '../lib/hooks';
import { day, downloadCsv, plural } from '../lib/format';
import { useLive } from '../context/Live';
import { Person, place, useMoney } from '../components/bits';
import { Badge, Button, Empty, Failed, Loading, PageHead, Pager, SearchField, Segmented } from '../components/ui';

const PAGE = 25;
const tests = { current: (t) => t.current, late: (t) => t.overdue > 0, past: (t) => !t.current, all: () => true };

export default function Tenants() {
  useTitle('Tenants');
  const { open } = useLive();
  const navigate = useNavigate();
  const money = useMoney();
  const [q, setQ] = useState('');
  const [show, setShow] = useState('current');
  const [page, setPage] = useState(1);
  const { data, error, reload } = useApi('/tenants');
  const words = useDebounced(q.trim().toLowerCase(), 120);
  const digits = /^[\d\s()+.-]+$/.test(words) ? words.replace(/\D/g, '').slice(-10) : ''; // a phone number typed with or without dashes
  const found = (data || []).filter((t) => !words || (digits.length > 2 && t.phone.replace(/\D/g, '').includes(digits)) || [t.name, t.phone, t.email, t.lease && place(t.lease)].some((x) => x?.toLowerCase().includes(words)));
  const list = found.filter(tests[show]);
  const pages = Math.max(Math.ceil(list.length / PAGE), 1);
  const at = Math.min(page, pages);
  const count = (key) => found.filter(tests[key]).length;
  const status = (t) => (t.overdue > 0 ? <Badge tone="bad">{money(t.overdue)} late</Badge> : t.balance > 0 ? <Badge tone="warn">{money(t.balance)} due</Badge> : t.current ? <Badge tone="ok">Paid</Badge> : <Badge>{t.lease ? 'Moved out' : 'No home yet'}</Badge>);
  const save = () => downloadCsv('tenants.csv', ['Name', 'Phone', 'Email', 'Home', 'Property', 'Rent', 'Moved in', 'Lease ends', 'Owes', 'Late'], list.map((t) => [t.name, t.phone, t.email, t.lease?.unit.label, t.lease?.property.name, t.lease?.rent, t.lease?.start, t.lease?.end, t.balance, t.overdue]));
  return (
    <>
      <PageHead title="Tenants" sub={data && plural(data.filter((t) => t.current).length, 'current tenant')}>
        <Button icon={Download} onClick={save} disabled={!list.length}>Export</Button>
        <Button variant="primary" icon={UserPlus} onClick={() => open('tenantForm')}>New tenant</Button>
      </PageHead>
      <div className="toolbar">
        <SearchField value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Name, phone or flat" />
        <Segmented label="Show" value={show} onChange={(v) => { setShow(v); setPage(1); }} options={[['current', `Current ${count('current')}`], ['late', `Late ${count('late')}`], ['past', `Past ${count('past')}`], ['all', 'All']]} />
      </div>
      <section className="card card-flush">
        {!data && (error ? <Failed error={error} retry={reload} /> : <Loading />)}
        {data && !list.length && <Empty icon={Users} title={data.length ? 'Nobody matches' : 'No tenants yet'} text={data.length ? 'Try another name or filter.' : 'Add a tenant with their home and rent.'}>{!data.length && <Button variant="primary" onClick={() => open('tenantForm')}>Add tenant</Button>}</Empty>}
        {list.length > 0 && (
          <table className="table cards-on-phone">
            <thead><tr><th>Tenant</th><th>Home</th><th className="num">Rent</th><th>Moved in</th><th>Lease ends</th><th>Status</th></tr></thead>
            <tbody>
              {list.slice((at - 1) * PAGE, at * PAGE).map((t) => (
                <tr key={t._id} onClick={() => navigate(`/tenants/${t._id}`)}>
                  <td className="cell-main"><button type="button" onClick={(e) => { e.stopPropagation(); navigate(`/tenants/${t._id}`); }}><Person name={t.name} sub={t.phone} /></button></td>
                  <td data-label="Home">{t.lease ? <span className="two-lines">{t.lease.unit.label}<small>{t.lease.property.name}</small></span> : <span className="muted">None</span>}</td>
                  <td data-label="Rent" className="num">{t.lease ? money(t.lease.rent) : ''}</td>
                  <td data-label="Moved in" className="nowrap">{t.lease ? day(t.lease.start) : ''}</td>
                  <td data-label="Lease ends" className="nowrap">{t.current ? day(t.lease.end) || <span className="muted">Open</span> : ''}</td>
                  <td data-label="Status">{status(t)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <Pager page={at} pages={pages} onPage={setPage} />
    </>
  );
}
