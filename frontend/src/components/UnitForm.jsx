import { useState } from 'react';
import { patch, post, remove } from '../lib/api';
import { useSave } from '../lib/hooks';
import { useLive } from '../context/Live';
import { Button, FormError, Modal, Switch, TextArea, TextField, useFeedback } from './ui';

export default function UnitForm({ unit, property, onClose }) {
  const { touch } = useLive();
  const { toast, confirm } = useFeedback();
  const [form, setForm] = useState({ label: '', floor: 1, beds: '', baths: '', size: '', rent: '', off: false, notes: '', ...unit });
  const bind = (key) => ({ value: form[key] ?? '', onChange: (e) => setForm({ ...form, [key]: e.target.value }) });
  const num = { type: 'number', inputMode: 'decimal', min: 0 };
  const { run, busy, error } = useSave(async () => {
    const { label, floor, beds, baths, size, rent, off, notes } = form;
    const body = { label, floor, beds, baths, size, rent, off, notes };
    await (unit ? patch(`/properties/units/${unit._id}`, body) : post(`/properties/${property._id}/units`, body));
    touch();
    toast(unit ? 'Unit saved' : 'Unit added');
    onClose();
  });
  const drop = useSave(async () => {
    if (!(await confirm({ title: `Delete ${unit.label}?`, text: 'It has no tenant records, so nothing else is lost.', action: 'Delete unit' }))) return;
    await remove(`/properties/units/${unit._id}`);
    touch();
    toast('Unit deleted');
    onClose();
  });
  return (
    <Modal title={unit ? `Edit ${unit.label}` : 'New unit'} sub={property?.name} onClose={onClose} onSubmit={run}
      footer={<>{unit && !unit.tenant && <Button variant="quiet-danger" busy={drop.busy} onClick={drop.run}>Delete</Button>}<span className="grow" /><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={busy}>{unit ? 'Save' : 'Add unit'}</Button></>}>
      <FormError>{error || drop.error}</FormError>
      <div className="form-grid">
        <TextField label="Name or number" placeholder="3B" {...bind('label')} />
        <TextField label="Floor" type="number" inputMode="numeric" hint="0 is the ground floor." {...bind('floor')} />
        <TextField label="Asking rent a month" {...num} {...bind('rent')} />
        <TextField label="Size in sq ft" optional {...num} {...bind('size')} />
        <TextField label="Bedrooms" optional {...num} {...bind('beds')} />
        <TextField label="Bathrooms" optional {...num} {...bind('baths')} />
      </div>
      {unit?.lease && <p className="field-hint">The asking rent is for the next tenant. To change what {unit.tenant.name} pays, edit their lease.</p>}
      <Switch label="Off the market" hint="Not for rent now, for example during renovation." checked={form.off} disabled={Boolean(unit?.lease)} onChange={(off) => setForm({ ...form, off })} />
      <TextArea label="Notes" optional rows={2} {...bind('notes')} />
    </Modal>
  );
}
