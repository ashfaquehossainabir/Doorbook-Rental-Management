import { useEffect, useMemo, useState } from 'react';
import { Camera, X } from 'lucide-react';
import { post, uploadPhoto } from '../lib/api';
import { useApi, useSave } from '../lib/hooks';
import { REPAIR_KINDS } from '../lib/options';
import { useAuth } from '../context/Auth';
import { useLive } from '../context/Live';
import { Button, FormError, Modal, SelectField, Switch, TextArea, TextField, useFeedback } from './ui';

export function PhotoPicker({ files, onChange, max = 6 }) {
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);
  return (
    <div className="photos">
      {previews.map((src, i) => <span key={src}><img src={src} alt={`Photo ${i + 1}`} /><button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => onChange(files.filter((_, n) => n !== i))}><X size={14} /></button></span>)}
      {files.length < max && <label className="photo-add"><Camera size={20} /><span>Add photo</span><input type="file" accept="image/*" multiple onChange={(e) => { onChange([...files, ...e.target.files].slice(0, max)); e.target.value = ''; }} /></label>}
    </div>
  );
}

// Tenants ask for a repair in their own home. Landlords choose the property and unit.
export default function RepairForm({ property = '', unit = '', onClose }) {
  const { isTenant } = useAuth();
  const { touch, open } = useLive();
  const { toast } = useFeedback();
  const { data: properties } = useApi(isTenant ? null : '/properties');
  const [form, setForm] = useState({ property, unit, title: '', kind: 'plumbing', details: '', urgent: false, access: '' });
  const [files, setFiles] = useState([]);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const at = properties?.find((p) => p._id === form.property);
  const { run, busy, error } = useSave(async () => {
    const saved = await post('/repairs', form);
    let failed = 0;
    for (const file of files) await uploadPhoto(saved._id, file).catch(() => { failed += 1; });
    touch();
    toast(failed ? 'Saved, but a photo did not upload. You can add it again below.' : isTenant ? 'Sent to your landlord' : 'Repair added', failed ? 'bad' : 'ok');
    open('repair', { id: saved._id });
  });
  return (
    <Modal title={isTenant ? 'Ask for a repair' : 'New repair'} onClose={onClose} onSubmit={run} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={busy}>{isTenant ? 'Send request' : 'Add repair'}</Button></>}>
      <FormError>{error}</FormError>
      {!isTenant && (
        <div className="form-grid">
          <SelectField label="Property" value={form.property} onChange={(e) => setForm({ ...form, property: e.target.value, unit: '' })}><option value="">Choose a property</option>{properties?.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</SelectField>
          <SelectField label="Unit" value={form.unit} onChange={set('unit')}><option value="">Shared area</option>{at?.units.map((u) => <option key={u._id} value={u._id}>{u.label}{u.tenant ? `, ${u.tenant.name}` : ''}</option>)}</SelectField>
        </div>
      )}
      <TextField label="What is wrong?" placeholder="Kitchen sink is leaking" value={form.title} onChange={set('title')} />
      <div className="field">
        <span className="label">Type</span>
        <div className="kinds">{Object.entries(REPAIR_KINDS).map(([k, [label, Icon]]) => <button key={k} type="button" className="kind-pick" aria-pressed={form.kind === k} onClick={() => setForm({ ...form, kind: k })}><Icon size={18} />{label}</button>)}</div>
      </div>
      <TextArea label="Details" optional value={form.details} onChange={set('details')} />
      <Switch label="Urgent" hint="Water, gas or electricity is unsafe, or the home cannot be used." checked={form.urgent} onChange={(urgent) => setForm({ ...form, urgent })} />
      <TextField label="Best time to visit" optional placeholder="After 6 PM on weekdays" value={form.access} onChange={set('access')} />
      <div className="field"><span className="label">Photos<span className="optional">Optional</span></span><PhotoPicker files={files} onChange={setFiles} /></div>
    </Modal>
  );
}
