import { useState } from 'react';
import { patch, post, remove } from '../lib/api';
import { useApi, useSave } from '../lib/hooks';
import { useLive } from '../context/Live';
import { Button, FormError, Modal, SelectField, TextArea, TextField, useFeedback } from './ui';

export default function NoticeForm({ notice, onClose }) {
  const { touch } = useLive();
  const { toast, confirm } = useFeedback();
  const { data: properties } = useApi('/properties');
  const [form, setForm] = useState({ title: notice?.title || '', body: notice?.body || '', property: notice?.property?._id || '' });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const { run, busy, error } = useSave(async () => {
    await (notice ? patch(`/notices/${notice._id}`, form) : post('/notices', form));
    touch();
    toast(notice ? 'Notice saved' : 'Notice posted');
    onClose();
  });
  const drop = useSave(async () => {
    if (!(await confirm({ title: 'Delete this notice?', text: 'Tenants will no longer see it.', action: 'Delete notice' }))) return;
    await remove(`/notices/${notice._id}`);
    touch();
    toast('Notice deleted');
    onClose();
  });
  return (
    <Modal title={notice ? 'Edit notice' : 'New notice'} sub="Tenants see it when they sign in." onClose={onClose} onSubmit={run}
      footer={<>{notice && <Button variant="quiet-danger" busy={drop.busy} onClick={drop.run}>Delete</Button>}<span className="grow" /><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={busy}>{notice ? 'Save' : 'Post notice'}</Button></>}>
      <FormError>{error || drop.error}</FormError>
      <SelectField label="For" value={form.property} onChange={set('property')}><option value="">All tenants</option>{properties?.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</SelectField>
      <TextField label="Title" placeholder="Water off on Saturday morning" value={form.title} onChange={set('title')} />
      <TextArea label="Message" rows={5} value={form.body} onChange={set('body')} />
    </Modal>
  );
}
