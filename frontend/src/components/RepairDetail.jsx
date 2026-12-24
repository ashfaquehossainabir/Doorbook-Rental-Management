import { useState } from 'react';
import { MessageCircle, Phone, Send, Trash2 } from 'lucide-react';
import { patch, photoUrl, post, remove, uploadPhoto } from '../lib/api';
import { useApi, useSave } from '../lib/hooks';
import { day, since, whatsapp } from '../lib/format';
import { REPAIR_KINDS, REPAIR_STATUS } from '../lib/options';
import { useAuth } from '../context/Auth';
import { useLive } from '../context/Live';
import { place, RepairState, useMoney } from './bits';
import { Badge, Button, cx, Failed, FormError, Loading, Modal, Segmented, TextField, useFeedback } from './ui';

function Work({ repair, save, busy, onType }) {
  const money = useMoney();
  const [form, setForm] = useState({ worker: repair.worker || '', workerPhone: repair.workerPhone || '', visitOn: repair.visitOn || '', cost: repair.cost ?? '', paidBy: repair.paidBy || 'landlord' });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  return (
    <fieldset className="panel" onInput={onType}>
      <h3>Work and cost</h3>
      <div className="form-grid">
        <TextField label="Worker" optional value={form.worker} onChange={set('worker')} />
        <TextField label="Worker phone" type="tel" optional value={form.workerPhone} onChange={set('workerPhone')} />
        <TextField label="Visit on" type="date" optional value={form.visitOn} onChange={set('visitOn')} />
        <TextField label="Cost" type="number" inputMode="decimal" min="0" step="any" optional value={form.cost} onChange={set('cost')} />
      </div>
      {Number(form.cost) > 0 && repair.tenant && <Segmented label="Who pays" value={form.paidBy} onChange={(paidBy) => setForm({ ...form, paidBy })} options={[['landlord', 'I pay'], ['tenant', 'Bill the tenant']]} />}
      {Number(form.cost) > 0 && <p className="field-hint">{form.paidBy === 'tenant' ? `Adds a ${money(Number(form.cost))} bill for ${repair.tenant?.name}, due in 7 days.` : 'Goes into your expenses for this property.'}</p>}
      <div className="row-end"><Button variant="soft" busy={busy} onClick={() => save(form, 'Saved', true)}>Save work and cost</Button></div>
    </fieldset>
  );
}

export default function RepairDetail({ id, onClose }) {
  const { account, isTenant } = useAuth();
  const { touch } = useLive();
  const { toast, confirm } = useFeedback();
  const { data: r, error: failed, reload } = useApi(`/repairs/${id}`);
  const [text, setText] = useState('');
  const [unsaved, setUnsaved] = useState(false);
  const act = useSave(async (work, done) => { await work(); touch(); if (done) toast(done); });
  const save = (body, done, work) => act.run(async () => { await patch(`/repairs/${id}`, body); if (work) setUnsaved(false); }, done);
  const send = () => text.trim() && act.run(async () => { await post(`/repairs/${id}/comments`, { text }); setText(''); });
  const close = () => { touch(); onClose(); }; // opening it cleared its "new" mark
  if (!r) return <Modal title="Repair" onClose={onClose}>{failed ? <Failed error={failed} retry={reload} /> : <Loading />}</Modal>;
  const phone = isTenant ? r.workerPhone : r.tenant?.phone;
  const drop = async () => { if (await confirm({ title: 'Delete this repair?', text: 'Its photos and messages are deleted too.', action: 'Delete repair' })) { let gone; await act.run(async () => { await remove(`/repairs/${id}`); gone = true; }, 'Repair deleted'); if (gone) onClose(); } };
  const cancel = async () => { if (await confirm({ title: 'Cancel this request?', text: 'Your landlord will see that it is no longer needed.', action: 'Cancel request', keep: 'Keep it' })) act.run(() => post(`/repairs/${id}/cancel`), 'Request cancelled'); };
  return (
    <Modal title={r.title} sub={`Repair ${r.ref}, ${place(r)}`} size="lg" onClose={close} dirty={unsaved || Boolean(text.trim())}
      footer={isTenant ? (['new', 'scheduled'].includes(r.status) ? <Button variant="quiet-danger" onClick={cancel}>Cancel request</Button> : null) : <><Button variant="quiet-danger" icon={Trash2} onClick={drop}>Delete</Button><span className="grow" /><Button onClick={close}>Close</Button></>}>
      <FormError>{act.error}</FormError>
      <div className="split">
        <div className="stack">
          <div className="tag-row">{isTenant && <RepairState status={r.status} />}{r.urgent && <Badge tone="bad">Urgent</Badge>}<Badge>{REPAIR_KINDS[r.kind][0]}</Badge></div>
          {!isTenant && <Segmented label="Status" value={r.status} onChange={(status) => status !== r.status && save({ status }, `Marked: ${REPAIR_STATUS[status][0].toLowerCase()}`)} options={Object.entries(REPAIR_STATUS).map(([k, [label]]) => [k, label])} />}
          {r.details && <p className="prose">{r.details}</p>}
          <dl className="facts">
            {!isTenant && r.tenant && <div><dt>Tenant</dt><dd>{r.tenant.name}</dd></div>}
            {r.access && <div><dt>Best time to visit</dt><dd>{r.access}</dd></div>}
            {isTenant && r.worker && <div><dt>Worker</dt><dd>{r.worker}</dd></div>}
            {isTenant && r.visitOn && <div><dt>Visit</dt><dd>{day(r.visitOn, 'weekday')}</dd></div>}
          </dl>
          {phone && <div className="contact-row"><a className="btn btn-plain btn-sm" href={`tel:${phone.replace(/[^\d+]/g, '')}`}><Phone size={16} /><span>Call {isTenant ? 'worker' : 'tenant'}</span></a><a className="btn btn-plain btn-sm" href={whatsapp(phone, `About "${r.title}": `, account)} target="_blank" rel="noreferrer"><MessageCircle size={16} /><span>WhatsApp</span></a></div>}
          <div className="photos">
            {r.photos.map((key, i) => <a key={key} href={photoUrl(key)} target="_blank" rel="noreferrer"><img src={photoUrl(key)} alt={`Photo ${i + 1} of ${r.title}`} /></a>)}
            {r.photos.length < 6 && <label className="photo-add"><span>{act.busy ? 'Saving' : 'Add photo'}</span><input type="file" accept="image/*" multiple disabled={act.busy} onChange={(e) => { const files = [...e.target.files]; e.target.value = ''; act.run(async () => { try { for (const f of files.slice(0, 6 - r.photos.length)) await uploadPhoto(id, f); } catch (err) { touch(); throw err; } }, 'Photo added'); }} /></label>}
          </div>
          {!isTenant && <Work repair={r} save={save} busy={act.busy} onType={() => setUnsaved(true)} />}
        </div>
        <section className="talk">
          <h3>Updates</h3>
          <ol>{r.events.map((e) => <li key={e._id} className={cx(`is-${e.kind}`, (e.role === 'tenant') === isTenant && 'is-mine')}>{e.kind === 'comment' ? <p>{e.text}</p> : <b>{e.text}</b>}<small>{e.name}, {since(e.at).toLowerCase()}</small></li>)}</ol>
          <form className="talk-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <input className="input" aria-label="Message" placeholder={isTenant ? 'Message your landlord' : r.tenant ? 'Message the tenant' : 'Add a note'} value={text} onChange={(e) => setText(e.target.value)} />
            <Button type="submit" variant="primary" icon={Send} aria-label="Send" disabled={!text.trim()} busy={act.busy && Boolean(text)} />
          </form>
        </section>
      </div>
    </Modal>
  );
}
