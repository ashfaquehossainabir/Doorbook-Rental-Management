import { Megaphone, Pencil, Plus } from 'lucide-react';
import { useApi, useTitle } from '../lib/hooks';
import { since } from '../lib/format';
import { useLive } from '../context/Live';
import { Badge, Button, Empty, Failed, Loading, PageHead } from '../components/ui';

export default function Notices() {
  useTitle('Notices');
  const { open } = useLive();
  const { data, error, reload } = useApi('/notices');
  return (
    <>
      <PageHead title="Notices" sub="Tenants with a login see these on their home page."><Button variant="primary" icon={Plus} onClick={() => open('notice')}>New notice</Button></PageHead>
      {!data && (error ? <Failed error={error} retry={reload} /> : <Loading />)}
      {data && !data.length && <div className="card"><Empty icon={Megaphone} title="No notices yet" text="Tell one building, or everyone, about water cuts, cleaning or a new payment number." /></div>}
      <div className="notices">{data?.map((n) => <article key={n._id} className="card"><header><Badge tone={n.property ? 'info' : 'accent'}>{n.property?.name || 'All tenants'}</Badge><Button size="sm" variant="ghost" icon={Pencil} aria-label={`Edit ${n.title}`} onClick={() => open('notice', { notice: n })} /></header><h2>{n.title}</h2><p className="prose">{n.body}</p><small>{since(n.createdAt)}</small></article>)}</div>
    </>
  );
}
