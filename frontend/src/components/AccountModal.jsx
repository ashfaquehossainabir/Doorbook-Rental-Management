import { useState } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { patch, post, token } from '../lib/api';
import { useSave } from '../lib/hooks';
import { useAuth } from '../context/Auth';
import { useTheme } from '../context/Theme';
import { Avatar, Button, FormError, Modal, PasswordField, Segmented, TextField, useFeedback } from './ui';

export default function AccountModal({ onClose }) {
  const { user, account, isTenant, setUser, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const { toast } = useFeedback();
  const [tab, setTab] = useState('profile');
  const [form, setForm] = useState({ name: user.name, phone: user.phone || '' });
  const [pw, setPw] = useState({ current: '', password: '' });
  const [leaving, setLeaving] = useState(false);
  const profile = useSave(async () => { setUser(await patch('/auth/me', form)); toast('Profile saved'); });
  const password = useSave(async () => {
    const r = await post('/auth/change-password', pw);
    token.set(r.token, token.remembered());
    setPw({ current: '', password: '' });
    toast('Password changed. Other devices are signed out.');
  });
  const leave = () => { setLeaving(true); setTimeout(signOut, 1200); };
  const isProfile = tab === 'profile';
  const active = isProfile ? profile : password;
  return (
    <Modal
      title="Your account" onClose={onClose} onSubmit={active.run}
      footer={
        <>
          <Button variant="quiet-danger" icon={LogOut} busy={leaving} onClick={leave}>{leaving ? 'Signing out' : 'Sign out'}</Button>
          <span className="grow" />
          <Button type="submit" variant="primary" busy={active.busy}>{isProfile ? 'Save profile' : 'Change password'}</Button>
        </>
      }
    >
      <div className="account-card"><Avatar name={user.name} color={user.color} size={54} /><div><b>{user.name}</b><span>{user.email}</span><span>{isTenant ? `Tenant of ${account.name}` : 'Landlord'}</span></div></div>
      <Segmented label="Account section" value={tab} onChange={setTab} options={[['profile', 'Profile'], ['password', 'Password']]} />
      <FormError>{active.error}</FormError>
      {isProfile ? (
        <div className="form-grid">
          <TextField label="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <TextField label="Phone" type="tel" optional={!isTenant} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <div className="field wide"><span className="label">Appearance</span><Segmented label="Appearance" value={theme} onChange={setTheme} options={[['light', 'Light'], ['dark', 'Dark']]} /></div>
        </div>
      ) : (
        <div className="stack">
          <PasswordField label="Current password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
          <PasswordField label="New password" autoComplete="new-password" hint="At least 8 characters." value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} />
          <p className="field-hint icon-line"><KeyRound size={15} />Changing it signs you out on every other device.</p>
        </div>
      )}
    </Modal>
  );
}
