import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { patch, post } from '../lib/api';
import { useSave } from '../lib/hooks';
import { plural } from '../lib/format';
import { PROPERTY_TYPES } from '../lib/options';
import { useLive } from '../context/Live';
import { Button, FormError, Modal, SelectField, TextArea, TextField, useFeedback } from './ui';

// 5 floors with 2 flats each become 1A, 1B, 2A, 2B and so on.
function layout(type, floors, per, rent) {
  if (type === 'house') return [{ label: 'Whole house', floor: 0, rent }];
  const list = [];
  for (let f = 1; f <= floors; f += 1) {
    for (let n = 0; n < per; n += 1) {
      const letter = String.fromCharCode(65 + n);
      const label = type === 'building' && per <= 26 ? `${f}${letter}` : type === 'commercial' && floors === 1 ? `Shop ${n + 1}` : `${f}${String(n + 1).padStart(2, '0')}`;
      list.push({ label, floor: type === 'commercial' && floors === 1 ? 0 : f, rent });
    }
  }
  return list;
}

export default function PropertyForm({ property, onClose }) {
  const { touch } = useLive();
  const { toast } = useFeedback();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', type: 'building', area: '', address: '', caretaker: '', caretakerPhone: '', notes: '', ...property });
  const [plan, setPlan] = useState({ floors: 4, per: 2, rent: '' });
  const bind = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) });
  const count = (key, label, max) => <TextField label={label} type="number" inputMode="numeric" min="1" max={max} value={plan[key]} onChange={(e) => setPlan({ ...plan, [key]: e.target.value })} />;
  const units = property ? [] : layout(form.type, Math.min(Number(plan.floors) || 0, 60), Math.min(Number(plan.per) || 0, 40), Number(plan.rent) || 0);
  const { run, busy, error } = useSave(async () => {
    const { name, type, area, address, caretaker, caretakerPhone, notes } = form;
    const body = { name, type, area, address, caretaker, caretakerPhone, notes };
    const saved = property ? await patch(`/properties/${property._id}`, body) : await post('/properties', { ...body, units });
    touch();
    toast(property ? 'Property saved' : 'Property added');
    onClose();
    if (!property) navigate(`/properties/${saved._id}`);
  });
  return (
    <Modal title={property ? 'Edit property' : 'New property'} onClose={onClose} onSubmit={run} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={busy}>{property ? 'Save' : 'Add property'}</Button></>}>
      <FormError>{error}</FormError>
      <div className="form-grid">
        <TextField label="Name" placeholder="Rahman Villa" {...bind('name')} />
        <SelectField label="Type" {...bind('type')}>{Object.entries(PROPERTY_TYPES).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</SelectField>
        <TextField label="Area" optional {...bind('area')} />
        <TextField label="Address" optional {...bind('address')} />
      </div>
      {!property && (
        <fieldset className="panel">
          <h3>Units</h3>
          {form.type !== 'house' && <div className="form-grid form-three">{count('floors', 'Floors', 60)}{count('per', 'Units on each floor', 40)}<TextField label="Usual rent" type="number" inputMode="decimal" min="0" value={plan.rent} onChange={(e) => setPlan({ ...plan, rent: e.target.value })} /></div>}
          {form.type === 'house' && <TextField label="Usual rent" type="number" inputMode="decimal" min="0" value={plan.rent} onChange={(e) => setPlan({ ...plan, rent: e.target.value })} />}
          <p className="field-hint">{units.length ? `Makes ${plural(units.length, 'unit')}: ${units.slice(0, 5).map((u) => u.label).join(', ')}${units.length > 5 ? ` to ${units.at(-1).label}` : ''}. You can rename, add or remove units later.` : 'You can add units later.'}</p>
        </fieldset>
      )}
      <div className="form-grid">
        <TextField label="Caretaker" optional {...bind('caretaker')} />
        <TextField label="Caretaker phone" type="tel" optional {...bind('caretakerPhone')} />
      </div>
      <TextArea label="Notes" optional rows={2} {...bind('notes')} />
    </Modal>
  );
}
