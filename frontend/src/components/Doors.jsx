// Every unit is coloured by how its money stands. Home shows plain chips; the property
// cards and the floor plan on the property page all use the same doors.
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/Auth';
import { useLive } from '../context/Live';
import { DOORS } from '../lib/options';
import { money } from '../lib/format';
import { Badge, cx } from './ui';

const short = (label) => label.replace(/^(shop|flat|unit|room|office|apartment|apt)\s+/i, '').replace(/^whole house$/i, 'House');
export const Label = ({ text }) => <span className={short(text).length > 3 ? 'is-long' : undefined}>{short(text)}</span>;
const status = (u, currency) => (u.state === 'overdue' ? `${money(u.overdue, currency)} late` : u.state === 'due' ? `${money(u.balance, currency)} due` : DOORS[u.state][0]);

export const unitWords = (u, currency) => `${u.label}: ${[u.tenant?.name, status(u, currency)].filter(Boolean).join(', ')}`;

export function useOpenUnit(property) {
  const navigate = useNavigate();
  const { open } = useLive();
  return (u) => (u.tenant ? navigate(`/tenants/${u.tenant._id}`) : u.state === 'vacant' ? open('tenantForm', { unit: u._id }) : open('unitForm', { unit: u, property }));
}

export function UnitChip({ unit, property }) {
  const { account } = useAuth();
  const go = useOpenUnit(property);
  const words = unitWords(unit, account.currency);
  return <button type="button" className={`unit-chip unit-chip-${unit.state}`} title={words} aria-label={words} onClick={() => go(unit)}>{short(unit.label)}</button>;
}

export function DoorKey({ units }) {
  const seen = Object.keys(DOORS).map((s) => [s, units.filter((u) => u.state === s).length]).filter(([, n]) => n);
  return <ul className="door-key">{seen.map(([s, n]) => <li key={s}><i className={`door-dot door-${s}`} />{DOORS[s][0]}<b>{n}</b></li>)}</ul>;
}

// The building seen from the front: top floor first, ground floor at the bottom.
export function Elevation({ units, property }) {
  const { account } = useAuth();
  const { open } = useLive();
  const go = useOpenUnit(property);
  const floors = [...new Set(units.map((u) => u.floor))].sort((a, b) => b - a);
  return (
    <div className="elevation">
      {floors.map((f) => (
        <section key={f}>
          {floors.length > 1 && <h3>{f === 0 ? 'Ground' : f < 0 ? `Basement ${-f}` : `Floor ${f}`}</h3>}
          <div className="floor">
            {units.filter((u) => u.floor === f).map((u) => (
              <article key={u._id} className={cx('home', `home-${u.state}`)}>
                <button type="button" className="home-main" onClick={() => go(u)}>
                  <span className={cx('door', `door-${u.state}`)} aria-hidden="true"><Label text={u.label} /></span>
                  <span className="home-text">
                    <b>{u.tenant?.name || (u.state === 'off' ? 'Off the market' : 'Vacant')}</b>
                    <small>{u.label}, {money(u.lease?.rent ?? u.rent, account.currency)} a month</small>
                    {u.tenant ? <Badge tone={DOORS[u.state][1]}>{status(u, account.currency)}</Badge> : u.state === 'vacant' && <em>Add a tenant</em>}
                  </span>
                </button>
                <button type="button" className="home-edit" onClick={() => open('unitForm', { unit: u, property })} aria-label={`Edit ${u.label}`}>Edit</button>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
