// A property drawn as a building, where each unit is a door
// in the colour of its money: green paid, amber due, red late.
import { MapPin } from 'lucide-react';
import { useAuth } from '../context/Auth';
import { Label, unitWords, useOpenUnit } from './Doors';
import { cx } from './ui';

const ROWS = 7;
const SMALL_ROWS = 10;
const COLS = 6;
// Top floor first. Above 7 rows the doors get smaller; above 10 the units are folded into wider rows.
function floorsOf(units) {
  const floors = new Map();
  for (const u of units) floors.set(u.floor, [...(floors.get(u.floor) || []), u]);
  const fold = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
  const rows = [...floors].sort(([a], [b]) => a - b).flatMap(([, list]) => fold(list, COLS)).reverse();
  if (rows.length <= ROWS) return { rows };
  if (rows.length <= SMALL_ROWS) return { rows, small: true };
  const all = [...units].sort((a, b) => a.floor - b.floor);
  return { rows: fold(all, Math.max(Math.ceil(all.length / SMALL_ROWS), COLS)).reverse(), small: true };
}

const Door = ({ unit, property }) => {
  const { account } = useAuth();
  const go = useOpenUnit(property);
  const words = unitWords(unit, account.currency);
  return <button type="button" className={cx('door', `door-${unit.state}`)} title={words} aria-label={words} onClick={() => go(unit)}><Label text={unit.label} /></button>;
};
const Painted = ({ unit }) => <span className={cx('door', `door-${unit.state}`)}><Label text={unit.label} /></span>;

export function Building({ property, units, still }) {
  const { rows, small } = floorsOf(units);
  const Unit = still ? Painted : Door;
  return (
    <div className={cx('building', `building-${property.type}`, `tint-${property.tint}`, small && 'is-small')} style={{ '--cols': Math.max(1, ...rows.map((r) => r.length)) }}>
      <div className="roof" aria-hidden="true"><i /><i /></div>
      <div className="facade">
        {rows.map((row) => <div key={row[0]._id} className="storey">{row.map((u) => <Unit key={u._id} unit={u} property={property} />)}</div>)}
        {!rows.length && <p className="facade-empty">No units yet</p>}
      </div>
    </div>
  );
}

export const Tree = ({ size = 74 }) => (
  <svg className="tree" width={size * 0.62} height={size} viewBox="0 0 46 74" aria-hidden="true">
    <path d="M21 42h4l1.500 32h-7z" fill="var(--trunk)" /><circle cx="23" cy="25" r="22" fill="var(--leaf)" /><path d="M23 3a22 22 0 0 1 0 44 27 27 0 0 0 0-44z" fill="var(--leaf-2)" />
  </svg>
);

// Sky, sun or moon, clouds and a far skyline, behind whatever stands in front.
export const Sky = () => (
  <svg className="sky" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <circle cx="905" cy="104" r="74" fill="var(--sun)" opacity=".28" /><circle cx="905" cy="104" r="46" fill="var(--sun)" />
    <g fill="var(--cloud)"><path d="M612 92a24 24 0 0 1 44-13 31 31 0 0 1 57 8 19 19 0 0 1 5 37H618a16 16 0 0 1-6-32z" /><path d="M1010 176a18 18 0 0 1 33-9 23 23 0 0 1 42 6 14 14 0 0 1 4 27h-75a12 12 0 0 1-4-24z" /><path d="M300 190a16 16 0 0 1 30-8 20 20 0 0 1 37 5 13 13 0 0 1 3 25h-67a11 11 0 0 1-3-22z" opacity=".7" /></g>
    <path fill="var(--far)" d="M0 420V286h54v-46h62v72h40v-98h34v-16h30v16h26v80h58v-52h74v66h46V214h70v90h44v-44h58v-34h46v88h62v-70h38v-32h52v98h54v-58h76v76h40v-112h28v-18h34v18h22v90h66v-46h66v164z" />
    <path fill="var(--hill)" d="M0 420v-62c120-34 250-40 380-18s240 22 380-6 300-28 440 10v76z" />
  </svg>
);

// The picture on top of a property card.
export const Plot = ({ property, units, still }) => <div className="plot-view"><Sky /><Tree size={66} /><Building property={property} units={units} still={still} /><Tree size={84} /></div>;
export const PlaceLine = ({ p }) => <p className="place-line"><MapPin size={14} />{p.area || p.address || 'No address yet'}</p>;
