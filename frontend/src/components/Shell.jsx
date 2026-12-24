import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Banknote, BarChart3, Bell, Building2, CalendarClock, ChevronsUpDown, CircleCheckBig, DoorClosed, FileText, HandCoins, House, KeyRound, Megaphone, Menu, Moon, Plus, ReceiptText, Search, Settings, Sun, UserPlus, Users, Wallet, Wrench, X } from 'lucide-react';
import { useAuth } from '../context/Auth';
import { LiveProvider, useLive } from '../context/Live';
import { useTheme } from '../context/Theme';
import { useApi, useDebounced } from '../lib/hooks';
import { dayWords } from '../lib/format';
import AccountModal from './AccountModal';
import { place, useMoney, useToday } from './bits';
import { Avatar, Button, cx, Loading } from './ui';

export const Logo = ({ size = 34 }) => <img src="/logo.svg" width={size} height={size} alt="" />;

const landlordNav = [
  ['', [['/', 'Home', House]]],
  ['Homes', [['/properties', 'Properties', Building2], ['/tenants', 'Tenants', Users], ['/repairs', 'Repairs', Wrench], ['/notices', 'Notices', Megaphone]]],
  ['Money', [['/rent', 'Rent', KeyRound], ['/bills', 'Bills', ReceiptText], ['/payments', 'Payments', HandCoins], ['/expenses', 'Expenses', Wallet], ['/reports', 'Reports', BarChart3]]],
  ['Account', [['/settings', 'Settings', Settings]]],
];
const tenantNav = [['', [['/', 'Home', House], ['/payments', 'Payments', HandCoins], ['/repairs', 'Repairs', Wrench], ['/lease', 'My lease', FileText]]]];

// Closes a floating panel on Escape or a press outside it.
function usePanel() {
  const [show, setShow] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!show) return undefined;
    const out = (e) => !box.current?.contains(e.target) && setShow(false);
    const esc = (e) => e.key === 'Escape' && setShow(false);
    document.addEventListener('pointerdown', out);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc); };
  }, [show]);
  return [show, setShow, box];
}

function GlobalSearch({ onDone, autoFocus }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [show, setShow, box] = usePanel();
  const input = useRef(null);
  const slow = useDebounced(q.trim(), 200);
  const { data, loading } = useApi(slow.length > 1 ? `/search?q=${encodeURIComponent(slow)}` : null);
  useEffect(() => {
    const key = (e) => {
      if (e.key === '/' && !e.target.closest('input, textarea, select') && !document.querySelector('.modal')) { e.preventDefault(); input.current?.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  const go = (to) => { navigate(to); setQ(''); setShow(false); input.current?.blur(); onDone?.(); };
  const results = data ? [
    ...data.tenants.map((t) => [`/tenants/${t._id}`, <Avatar name={t.name} size={34} />, t.name, t.phone]),
    ...data.units.map((u) => [`/properties/${u.property._id}`, <i className="kind tone-mute"><DoorClosed size={17} /></i>, u.label, u.property.name]),
    ...data.properties.map((p) => [`/properties/${p._id}`, <i className="kind tone-mute"><Building2 size={17} /></i>, p.name, p.area]),
  ] : [];
  return (
    <div className="global-search" ref={box}>
      <Search size={17} />
      <input ref={input} className="input" type="search" placeholder="Search tenants, flats and properties" aria-label="Search" autoFocus={autoFocus} value={q}
        onFocus={() => setShow(true)} onChange={(e) => { setQ(e.target.value); setShow(true); }} onKeyDown={(e) => { if (e.key === 'Enter' && results[0] && !loading && slow === q.trim()) go(results[0][0]); if (e.key === 'Escape') onDone?.(); }} />
      {show && slow.length > 1 && (
        <div className="search-results">
          {results.map(([to, icon, name, sub], i) => <button type="button" key={i} onClick={() => go(to)}>{icon}<b>{name}</b><span>{sub}</span></button>)}
          {data && !results.length && <p>Nothing matches “{slow}”.</p>}
        </div>
      )}
    </div>
  );
}

function Alerts({ data }) {
  const { open } = useLive();
  const navigate = useNavigate();
  const money = useMoney();
  const today = useToday();
  const [show, setShow, box] = usePanel();
  const go = (action) => { setShow(false); action(); };
  const group = (title, list, tone, Icon, line) => list?.length > 0 && (
    <section><h3>{title}</h3>{list.map((x) => { const [name, sub, action] = line(x); return <button type="button" key={x._id} onClick={() => go(action)}><i className={`tone-${tone}`}><Icon size={16} /></i><span><b>{name}</b><small>{sub}</small></span></button>; })}</section>
  );
  return (
    <div className="alerts" ref={box}>
      <Button variant="ghost" icon={Bell} aria-label={data?.total ? `Notifications, ${data.total} waiting` : 'Notifications'} aria-expanded={show} onClick={() => setShow(!show)} />
      {data?.total > 0 && <em aria-hidden="true">{data.total}</em>}
      {show && (
        <div className="alerts-panel">
          <h2>Notifications</h2>
          {group('Payments to confirm', data?.claims, 'ok', Banknote, (p) => [`${p.tenant.name} sent ${money(p.amount)}`, place(p), () => navigate('/payments')])}
          {group('News on repairs', data?.repairs, 'accent', Wrench, (r) => [r.title, place(r), () => open('repair', { id: r._id })])}
          {group('Your bills to pay', data?.bills, 'warn', Wallet, (e) => [e.title, `${money(e.amount)}, ${dayWords(e.date, today)}`, () => open('expense', { expense: e })])}
          {group('Leases ending soon', data?.ending, 'info', CalendarClock, (l) => [l.tenant.name, `${place(l)}, ${dayWords(l.end, today)}`, () => navigate(`/tenants/${l.tenant._id}`)])}
          {data && !data.total && <p className="alerts-none"><CircleCheckBig size={18} />You are up to date.</p>}
        </div>
      )}
    </div>
  );
}

const landlordAdd = [['payment', 'Payment', HandCoins], ['tenantForm', 'Tenant', UserPlus], ['billSheet', 'Bills', ReceiptText], ['repairForm', 'Repair', Wrench], ['expense', 'Expense', Wallet], ['propertyForm', 'Property', Building2]];
const tenantAdd = [['claim', 'I have paid', HandCoins], ['repairForm', 'Ask for a repair', Wrench]];
function AddMenu({ className, round, items }) {
  const { open } = useLive();
  const [show, setShow, box] = usePanel();
  return (
    <div className={cx('add-menu', className)} ref={box}>
      {round ? <button type="button" className="tab-new" aria-label="Add" aria-expanded={show} onClick={() => setShow(!show)}><Plus size={24} /></button> : <Button variant="primary" icon={Plus} aria-expanded={show} onClick={() => setShow(!show)}>Add</Button>}
      {show && <div className="menu">{items.map(([view, label, Icon]) => <button type="button" key={view} onClick={() => { setShow(false); open(view); }}><Icon size={18} />{label}</button>)}</div>}
    </div>
  );
}

function Frame({ nav, tabs, add, tenant }) {
  const { user, account } = useAuth();
  const { theme, toggle } = useTheme();
  const { pathname } = useLocation();
  const { data: alerts } = useApi(tenant ? null : '/alerts');
  const waiting = { '/payments': alerts?.claims.length, '/repairs': alerts?.repairs.length };
  const [drawer, setDrawer] = useState(false);
  const [mine, setMine] = useState(false);
  const [searching, setSearching] = useState(false);
  const main = useRef(null);
  useEffect(() => { setDrawer(false); setMine(false); setSearching(false); window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    if (!drawer) return undefined;
    const esc = (e) => e.key === 'Escape' && setDrawer(false);
    document.addEventListener('keydown', esc);
    document.body.classList.add('no-scroll');
    return () => { document.removeEventListener('keydown', esc); document.body.classList.remove('no-scroll'); };
  }, [drawer]);
  const tab = ([to, label, Icon]) => <NavLink key={to} to={to} end={to === '/'}><Icon size={21} /><span>{label}</span></NavLink>;
  return (
    <div className="shell">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); main.current.focus(); }}>Skip to content</a>
      {drawer && <div className="scrim" onClick={() => setDrawer(false)} />}
      <aside className={cx('sidebar', drawer && 'is-open')}>
        <div className="brand">
          <Link to="/" aria-label="Doorbook home"><Logo /><span><b>Doorbook</b><small>{account.name}</small></span></Link>
          <Button variant="ghost" icon={X} className="drawer-close" aria-label="Close menu" onClick={() => setDrawer(false)} />
        </div>
        <nav aria-label="Main">
          {nav.map(([name, items]) => (
            <div key={name} className="nav-group">
              {name && <h2>{name}</h2>}
              {items.map(([to, label, Icon]) => <NavLink key={to} to={to} end={to === '/'} title={label}><Icon size={19} /><span>{label}</span>{waiting[to] > 0 && <em aria-label={`${waiting[to]} new`}>{waiting[to]}</em>}</NavLink>)}
            </div>
          ))}
        </nav>
        <button type="button" className="account" onClick={() => { setDrawer(false); setMine(true); }} aria-label="Your account">
          <Avatar name={user.name} size={38} /><span><b>{user.name}</b><small>{tenant ? 'Tenant' : 'Landlord'}</small></span><ChevronsUpDown size={16} />
        </button>
      </aside>
      <div className="content">
        <header className={cx('topbar', searching && 'is-searching')}>
          <Button variant="ghost" icon={Menu} className="menu-btn" aria-label="Open menu" onClick={() => setDrawer(true)} />
          <Link to="/" className="topbar-brand" aria-label="Doorbook home"><Logo /></Link>
          {!tenant && <GlobalSearch key={searching} autoFocus={searching} onDone={() => setSearching(false)} />}
          {searching && <Button variant="ghost" icon={X} aria-label="Close search" onClick={() => setSearching(false)} />}
          <div className="topbar-actions">
            {!tenant && <Button variant="ghost" icon={Search} className="search-btn" aria-label="Search" onClick={() => setSearching(true)} />}
            {!tenant && <Alerts data={alerts} />}
            <Button variant="ghost" icon={theme === 'dark' ? Sun : Moon} aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'} onClick={toggle} />
            <AddMenu className="new-btn" items={add} />
          </div>
        </header>
        <main id="main" ref={main} tabIndex={-1}><Suspense fallback={<Loading rows={6} />}><Outlet /></Suspense></main>
      </div>
      <nav className="tabbar" aria-label="Quick links">{tabs.slice(0, 2).map(tab)}<AddMenu round items={add} />{tabs.slice(2).map(tab)}</nav>
      {mine && <AccountModal onClose={() => setMine(false)} />}
    </div>
  );
}

export function LandlordShell() {
  const [[, [home]], [, [, tenants, repairs]], [, [rent]]] = landlordNav;
  return <LiveProvider><Frame nav={landlordNav} tabs={[home, rent, tenants, repairs]} add={landlordAdd} /></LiveProvider>;
}
export function TenantShell() {
  return <LiveProvider><Frame nav={tenantNav} tabs={tenantNav[0][1]} add={tenantAdd} tenant /></LiveProvider>;
}
