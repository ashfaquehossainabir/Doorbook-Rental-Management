import { Fragment, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { MailCheck, Moon, Sun } from 'lucide-react';
import { api, post } from '../lib/api';
import { useSave, useTitle } from '../lib/hooks';
import { useAuth } from '../context/Auth';
import { useTheme } from '../context/Theme';
import { Logo } from '../components/Shell';
import { DoorKey } from '../components/Doors';
import { Building, Sky, Tree } from '../components/Street';
import { Button, FormError, Loading, PasswordField, TextField, useFeedback } from '../components/ui';

const homes = (states) => states.map(([label, floor, state]) => ({ _id: label, label, floor, state }));
const scene = [
  [{ type: 'house', tint: 1 }, homes([['House', 0, 'paid']])],
  [{ type: 'building', tint: 0 }, homes([['1A', 1, 'paid'], ['1B', 1, 'due'], ['2A', 2, 'paid'], ['2B', 2, 'paid'], ['3A', 3, 'overdue'], ['3B', 3, 'paid'], ['4A', 4, 'paid'], ['4B', 4, 'vacant']])],
  [{ type: 'commercial', tint: 2 }, homes([['1', 0, 'paid'], ['2', 0, 'paid'], ['3', 0, 'due']])],
];
const AuthArt = () => <div className="auth-art" aria-hidden="true"><Sky /><div className="auth-street">{scene.map(([p, units], i) => <Fragment key={p.type}>{i > 0 && <Tree size={i > 1 ? 70 : 96} />}<Building property={p} units={units} still /></Fragment>)}</div></div>;

function Frame({ title, text, children, foot }) {
  const { theme, toggle } = useTheme();
  useTitle(title);
  return (
    <div className="auth">
      <section className="auth-side">
        <AuthArt />
        <div className="auth-brand"><Logo size={40} /><b>Doorbook</b></div>
        <div className="auth-words"><h2>Know which doors have paid.</h2><p>Rent, bills and repairs for every home you let, with a login for each tenant.</p><DoorKey units={scene.flatMap(([, u]) => u)} /></div>
      </section>
      <section className="auth-main">
        <Button variant="ghost" className="auth-theme" icon={theme === 'dark' ? Sun : Moon} aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'} onClick={toggle} />
        <div className="auth-box">
          <div className="auth-brand auth-brand-small"><Logo /><b>Doorbook</b></div>
          <h1>{title}</h1>{text && <p className="auth-text">{text}</p>}
          {children}
          {foot && <p className="auth-foot">{foot}</p>}
        </div>
      </section>
    </div>
  );
}

export function Login() {
  const { signIn } = useAuth();
  const [form, setForm] = useState({ email: '', password: '', remember: true });
  const { run, busy, error } = useSave(async () => signIn(await post('/auth/login', form), form.remember));
  return (
    <Frame title="Sign in" text="Welcome back." foot={<>New to Doorbook? <Link to="/signup">Create an account</Link></>}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <FormError>{error}</FormError>
        <TextField label="Email" type="email" autoComplete="email" required autoFocus value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <PasswordField autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <div className="auth-row"><label className="check"><input type="checkbox" checked={form.remember} onChange={(e) => setForm({ ...form, remember: e.target.checked })} />Keep me signed in</label><Link to="/forgot-password">Forgot password?</Link></div>
        <Button type="submit" variant="primary" size="lg" busy={busy}>Sign in</Button>
      </form>
    </Frame>
  );
}

export function Signup() {
  const { signIn } = useAuth();
  const { toast } = useFeedback();
  const [form, setForm] = useState({ accountName: '', name: '', phone: '', email: '', password: '' });
  const bind = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) });
  const { run, busy, error } = useSave(async () => {
    signIn(await post('/auth/signup', { ...form, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }), true);
    toast('Your account is ready');
  });
  return (
    <Frame title="Create your account" text="For landlords. Tenants join with a link from their landlord." foot={<>Already have an account? <Link to="/login">Sign in</Link></>}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <FormError>{error}</FormError>
        <div className="form-grid"><TextField label="Your name" autoComplete="name" required autoFocus {...bind('name')} /><TextField label="Phone" type="tel" autoComplete="tel" optional {...bind('phone')} /></div>
        <TextField label="Business name" optional autoComplete="organization" hint="Shown on receipts. Your own name is used if you leave it empty." {...bind('accountName')} />
        <TextField label="Email" type="email" autoComplete="email" required {...bind('email')} />
        <PasswordField autoComplete="new-password" required minLength={8} hint="At least 8 characters." {...bind('password')} />
        <Button type="submit" variant="primary" size="lg" busy={busy}>Create account</Button>
      </form>
    </Frame>
  );
}

export function Forgot() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const { run, busy, error } = useSave(async () => { await post('/auth/forgot', { email }); setSent(true); });
  const back = <Link to="/login">Back to sign in</Link>;
  if (sent) return <Frame title="Check your email" foot={back}><div className="sent"><MailCheck size={22} /><p>If an account uses <b>{email}</b>, a reset link is on its way. It works for 30 minutes.</p></div></Frame>;
  return (
    <Frame title="Reset your password" text="Enter your email and we will send you a link to choose a new one." foot={back}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <FormError>{error}</FormError>
        <TextField label="Email" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        <Button type="submit" variant="primary" size="lg" busy={busy}>Send reset link</Button>
      </form>
    </Frame>
  );
}

export function Reset() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const { signOut } = useAuth();
  const [password, setPassword] = useState('');
  const { run, busy, error } = useSave(async () => {
    await post('/auth/reset', { token: params.get('token') || '', password });
    signOut();
    toast('Password changed. Sign in with the new one.');
    navigate('/login', { replace: true });
  });
  return (
    <Frame title="Choose a new password" foot={<Link to="/forgot-password">Ask for a new link</Link>}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <FormError>{error}</FormError>
        <PasswordField label="New password" autoComplete="new-password" required minLength={8} autoFocus hint="At least 8 characters." value={password} onChange={(e) => setPassword(e.target.value)} />
        <Button type="submit" variant="primary" size="lg" busy={busy}>Save password</Button>
      </form>
    </Frame>
  );
}

// A tenant opening the link their landlord sent.
export function Join() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { user, signIn } = useAuth();
  const [invite, setInvite] = useState(null);
  const [problem, setProblem] = useState('');
  const [form, setForm] = useState({ email: '', password: '' });
  useEffect(() => {
    let live = true;
    api(`/auth/invite/${encodeURIComponent(token)}`).then(
      (r) => { if (live) { setInvite(r); setForm((f) => ({ ...f, email: f.email || r.email })); } },
      (err) => live && setProblem(err.message)
    );
    return () => { live = false; };
  }, [token]);
  const { run, busy, error } = useSave(async () => {
    signIn(await post('/auth/join', { token, ...form }), true);
    navigate('/', { replace: true });
  });
  const back = <Link to="/login">Go to sign in</Link>;
  if (problem) return <Frame title="This link does not work" text={problem} foot={back} />;
  if (!invite) return <Frame title="Opening your invitation"><Loading rows={3} /></Frame>;
  return (
    <Frame title={`Welcome, ${invite.name.split(' ')[0]}`} text={`${invite.landlord} invited you to see your rent and bills, and to ask for repairs.`} foot={<>Already joined? {back}</>}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <FormError>{error}</FormError>
        {user && <p className="note">You are signed in as {user.name}. Joining will switch to the new login.</p>}
        <TextField label="Email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <PasswordField label="Choose a password" autoComplete="new-password" required minLength={8} hint="At least 8 characters." value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <Button type="submit" variant="primary" size="lg" busy={busy}>Join</Button>
      </form>
    </Frame>
  );
}
