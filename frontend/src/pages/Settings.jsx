import { useState } from 'react';
import { Building2, KeyRound, MessageCircle, Users } from 'lucide-react';
import { patch } from '../lib/api';
import { useSave, useTitle } from '../lib/hooks';
import { CURRENCIES } from '../lib/options';
import { reminder } from '../lib/share';
import { useAuth } from '../context/Auth';
import { useMoney } from '../components/bits';
import { Button, Card, Field, FormError, PageHead, SelectField, Switch, TextArea, TextField, useFeedback } from '../components/ui';

const zones = Intl.supportedValuesOf?.('timeZone') || [];

function Section({ title, text, keys, children }) {
  const { account, setAccount } = useAuth();
  const { toast } = useFeedback();
  const [form, setForm] = useState(() => Object.fromEntries(keys.map((k) => [k, account[k] ?? ''])));
  const { run, busy, error } = useSave(async () => { setAccount(await patch('/account', form)); toast('Settings saved'); });
  const bind = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) });
  return (
    <form className="settings" onSubmit={(e) => { e.preventDefault(); run(); }}>
      <Card title={title}>
        <div className="stack">
          {text && <p className="ask-text">{text}</p>}
          <FormError>{error}</FormError>
          {children({ form, setForm, bind })}
          <div className="row-end"><Button type="submit" variant="primary" busy={busy}>Save</Button></div>
        </div>
      </Card>
    </form>
  );
}

const tabs = {
  business: () => (
    <Section title="Your details" text="Shown on receipts and in the tenant portal." keys={['name', 'phone', 'address', 'currency', 'timezone']}>
      {({ form, bind }) => (
        <div className="form-grid">
          <TextField label="Name" {...bind('name')} /><TextField label="Phone" type="tel" optional {...bind('phone')} />
          <TextField className="wide" label="Address" optional {...bind('address')} />
          <SelectField label="Currency" {...bind('currency')}>{[...new Set([form.currency, ...CURRENCIES])].map((c) => <option key={c} value={c}>{c}, {new Intl.DisplayNames('en', { type: 'currency' }).of(c)}</option>)}</SelectField>
          <SelectField label="Time zone" {...bind('timezone')}>{[...new Set([form.timezone, ...zones])].map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</SelectField>
        </div>
      )}
    </Section>
  ),
  rent: () => (
    <Section title="Rent" keys={['dueDay', 'lateFee']}>
      {({ form, setForm, bind }) => {
        const fee = (patch) => setForm({ ...form, lateFee: { ...form.lateFee, ...patch } });
        return (
          <>
            <SelectField label="Usual due day" hint="Used for new leases. Each lease can have its own." {...bind('dueDay')}>{Array.from({ length: 28 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</SelectField>
            <Switch label="Late fee" hint="Added once to each month's rent that is still unpaid. Rent from before this month is left alone." checked={form.lateFee.on} onChange={(on) => fee({ on })} />
            {form.lateFee.on && <div className="form-grid"><TextField label="Fee" type="number" inputMode="decimal" min="0" value={form.lateFee.amount} onChange={(e) => fee({ amount: e.target.value })} /><TextField label="Days after the due date" type="number" inputMode="numeric" min="0" max="60" value={form.lateFee.graceDays} onChange={(e) => fee({ graceDays: e.target.value })} /></div>}
          </>
        );
      }}
    </Section>
  ),
  tenants: () => (
    <Section title="Tenant portal" keys={['payInfo', 'emergency']}>
      {({ bind }) => <><TextArea label="How to pay you" optional rows={4} {...bind('payInfo')} /><TextArea label="In an emergency" optional rows={2} {...bind('emergency')} /></>}
    </Section>
  ),
  reminder: () => (
    <Section title="WhatsApp reminder" text="Opens in WhatsApp ready to send. Nothing is sent until you press send there." keys={['reminder']}>
      {({ form, setForm, bind }) => <Reminder form={form} setForm={setForm} bind={bind} />}
    </Section>
  ),
};
function Reminder({ form, setForm, bind }) {
  const { account } = useAuth();
  const money = useMoney();
  const sample = decodeURIComponent(reminder({ tenant: { name: 'Nusrat Jahan', phone: '0' }, unit: { label: '3B' }, property: { name: 'Rahman Villa' }, amount: 28500 }, { ...account, reminder: form.reminder }).split('text=')[1]);
  return (
    <>
      <TextArea label="Message" rows={4} {...bind('reminder')} />
      <Field label="Add a detail">{() => <div className="chips">{[['name', 'Tenant name'], ['amount', 'Amount late'], ['unit', 'Unit'], ['property', 'Property'], ['landlord', 'Your name']].map(([k, label]) => <button key={k} type="button" className="chip" onClick={() => setForm({ ...form, reminder: `${form.reminder.trimEnd()} {${k}}` })}>{label}</button>)}</div>}</Field>
      <div className="note"><b>How it looks, for {money(28500)}</b><p>{sample}</p></div>
    </>
  );
}

export default function Settings() {
  useTitle('Settings');
  const [tab, setTab] = useState('business');
  const Tab = tabs[tab];
  return (
    <>
      <PageHead title="Settings" />
      <div className="settings-split">
        <nav className="settings-nav" aria-label="Settings">
          {[['business', 'Your details', 'Name, address, currency', Building2], ['rent', 'Rent', 'Due day and late fee', KeyRound], ['tenants', 'Tenant portal', 'How to pay, emergencies', Users], ['reminder', 'Reminder', 'Your WhatsApp message', MessageCircle]].map(([key, name, about, Icon]) => (
            <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}><Icon size={19} /><span><b>{name}</b><small>{about}</small></span></button>
          ))}
        </nav>
        <Tab key={tab} />
      </div>
    </>
  );
}
