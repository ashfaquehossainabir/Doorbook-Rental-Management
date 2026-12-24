import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { patch, post } from '../lib/api';
import { useSave } from '../lib/hooks';
import { useAuth } from '../context/Auth';
import { useLive } from '../context/Live';
import LeaseFields, { leaseBody, newLease, useVacant } from './LeaseFields';
import { useToday } from './bits';
import { Button, FormError, Modal, Switch, TextArea, TextField, useFeedback } from './ui';

export default function TenantForm({ tenant, unit, onClose }) {
  const { account } = useAuth();
  const { touch } = useLive();
  const { toast } = useFeedback();
  const navigate = useNavigate();
  const today = useToday();
  const vacant = useVacant();
  const [form, setForm] = useState({ name: '', phone: '', email: '', idNumber: '', occupation: '', people: 1, permanentAddress: '', emergencyName: '', emergencyPhone: '', notes: '', ...tenant });
  const [housed, setHoused] = useState(true);
  const [lease, setLease] = useState(() => newLease(account, today, unit));
  const bind = (key) => ({ value: form[key] ?? '', onChange: (e) => setForm({ ...form, [key]: e.target.value }) });
  // Opened from a vacant door: fill in its asking rent once the units arrive.
  const shown = unit && lease.unit === unit && lease.rent === null && vacant.find(unit) ? { ...lease, rent: vacant.find(unit).rent || '' } : lease;
  const withHome = !tenant && housed && vacant.groups.length > 0;
  const { run, busy, error } = useSave(async () => {
    const keys = ['name', 'phone', 'email', 'idNumber', 'occupation', 'people', 'permanentAddress', 'emergencyName', 'emergencyPhone', 'notes'];
    const body = Object.fromEntries(keys.map((k) => [k, form[k] ?? '']));
    const saved = tenant ? await patch(`/tenants/${tenant._id}`, body) : await post('/tenants', { ...body, ...(withHome && { lease: leaseBody(shown, today) }) });
    touch();
    toast(tenant ? 'Tenant saved' : `${saved.name} added`);
    onClose();
    if (!tenant) navigate(`/tenants/${saved._id}`);
  });
  return (
    <Modal title={tenant ? 'Edit tenant' : 'New tenant'} onClose={onClose} onSubmit={run} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={busy}>{tenant ? 'Save' : 'Add tenant'}</Button></>}>
      <FormError>{error}</FormError>
      <div className="form-grid">
        <h3 className="wide form-title">Who they are</h3>
        <TextField label="Full name" autoComplete="off" {...bind('name')} />
        <TextField label="Phone" type="tel" autoComplete="off" {...bind('phone')} />
        <TextField label="Email" type="email" optional autoComplete="off" {...bind('email')} />
        <TextField label="National ID" optional {...bind('idNumber')} />
      </div>
      {!tenant && vacant.ready && (vacant.groups.length ? (
        <fieldset className="panel">
          <Switch label="Home and rent" hint="Turn off to save the tenant now and choose a home later." checked={housed} onChange={setHoused} />
          {housed && <LeaseFields value={shown} onChange={setLease} vacant={vacant} />}
        </fieldset>
      ) : <p className="note">There is no vacant unit right now. You can save the tenant and choose a home later.</p>)}
      <details className="panel" open={Boolean(tenant)}>
        <summary>More about the tenant</summary>
        <div className="form-grid">
          <TextField label="Work" optional {...bind('occupation')} />
          <TextField label="People living there" type="number" inputMode="numeric" min="1" {...bind('people')} />
          <TextField label="Emergency contact" optional {...bind('emergencyName')} />
          <TextField label="Emergency phone" type="tel" optional {...bind('emergencyPhone')} />
          <TextField className="wide" label="Permanent address" optional {...bind('permanentAddress')} />
          <TextArea className="wide" label="Private notes" optional rows={2} {...bind('notes')} />
        </div>
      </details>
    </Modal>
  );
}
