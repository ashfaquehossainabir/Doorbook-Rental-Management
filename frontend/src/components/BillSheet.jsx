import { useState } from 'react';
import { post } from '../lib/api';
import { useApi, useSave } from '../lib/hooks';
import { addDays, addMonths, monthOf, plural, round, sum } from '../lib/format';
import { BILLS, METERED, METER_UNIT } from '../lib/options';
import { useLive } from '../context/Live';
import { useMoney, useToday } from './bits';
import { Button, Empty, Failed, FormError, Loading, Modal, Segmented, SelectField, TextField, useFeedback } from './ui';

// Bills every home in a property at once: from meter readings, by splitting one total, or by hand.
export default function BillSheet({ property: chosen, period: startPeriod, onClose }) {
  const { touch } = useLive();
  const { toast } = useFeedback();
  const money = useMoney();
  const today = useToday();
  const { data: properties } = useApi('/properties');
  const [setup, setSetup] = useState({ property: chosen || '', kind: 'electricity', period: startPeriod || today.slice(0, 7), dueDate: addDays(today, 7), way: 'meter', rate: null, total: '' });
  const [cells, setCells] = useState({}); // what was typed, by lease
  const homes = (properties || []).filter((p) => p.units.some((u) => u.lease));
  const property = setup.property || homes[0]?._id || '';
  const metered = METERED.includes(setup.kind);
  const way = metered ? setup.way : setup.way === 'meter' ? 'split' : setup.way;
  const path = property && `/charges/sheet?property=${property}&kind=${setup.kind}&period=${setup.period}`;
  const { data: sheet, error: failed, loading, reload } = useApi(path || null);
  const change = (patch) => { setSetup({ ...setup, ...patch }); if ('property' in patch || 'kind' in patch || 'period' in patch) setCells({}); };
  const type = (lease, key, value) => setCells({ ...cells, [lease]: { ...cells[lease], [key]: value } });

  const rate = setup.rate ?? (sheet?.rate ? String(sheet.rate) : '');
  const open = (sheet?.rows || []).filter((r) => r.billed === null);
  const joining = open.filter((r) => !cells[r.lease]?.skip);
  // Split to the cent: the first homes carry the rounding, so the parts add up to the total.
  const cents = Math.round((Number(setup.total) || 0) * 100);
  const part = (i) => (joining.length ? (Math.floor(cents / joining.length) + (i < cents % joining.length ? 1 : 0)) / 100 : 0);
  const rows = open.map((r) => {
    const cell = cells[r.lease] || {};
    if (way === 'split') return { ...r, amount: cell.skip ? 0 : part(joining.indexOf(r)), body: { lease: r.lease } };
    if (way === 'hand') return { ...r, amount: Number(cell.amount) || 0, body: { lease: r.lease } };
    const prev = cell.prev ?? (r.prev === null ? '' : String(r.prev));
    const ready = prev !== '' && (cell.current ?? '') !== '';
    const used = ready ? round(Number(cell.current) - Number(prev)) : 0;
    return { ...r, prev, ready, low: used < 0, used, amount: used > 0 ? round(used * (Number(rate) || 0)) : 0, body: { lease: r.lease, prev, current: cell.current } };
  });
  const sending = rows.filter((r) => (way === 'meter' ? r.ready : r.amount > 0));
  const { run, busy, error } = useSave(async () => {
    if (!sending.length) throw new Error(way === 'meter' ? 'Enter a new reading for at least one home.' : 'Enter an amount first.');
    const r = await post('/charges/bulk', {
      property, kind: setup.kind, period: setup.period, dueDate: setup.dueDate, metered: way === 'meter', rate: way === 'meter' ? rate : undefined,
      rows: sending.map((x) => (way === 'meter' ? x.body : { ...x.body, amount: x.amount })),
    });
    touch();
    toast(`${plural(r.made, 'bill')} added`);
    onClose();
  });
  const ways = [...(metered ? [['meter', 'Meter readings']] : []), ['split', 'Split a total'], ['hand', 'Type amounts']];
  return (
    <Modal title="Bill a property" size="lg" onClose={onClose} onSubmit={run}
      footer={<><div className="foot-note"><span>{plural(sending.length, 'home')}</span><b>{money(sum(sending, (r) => r.amount))}</b></div><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={busy} disabled={!sending.length}>Add bills</Button></>}>
      <FormError>{error}</FormError>
      {properties && !homes.length ? <Empty title="No tenants to bill yet" text="Add a tenant to a unit first." /> : (
        <>
          <div className="form-grid form-four">
            <SelectField label="Property" value={property} onChange={(e) => change({ property: e.target.value })}>{homes.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</SelectField>
            <SelectField label="Bill" value={setup.kind} onChange={(e) => change({ kind: e.target.value, rate: null })}>{Object.entries(BILLS).filter(([k]) => k !== 'repair').map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</SelectField>
            <SelectField label="For" value={setup.period} onChange={(e) => change({ period: e.target.value })}>{[...new Set([0, -1, -2, -3].map((n) => addMonths(today.slice(0, 7), n)).concat(startPeriod || []))].map((p) => <option key={p} value={p}>{monthOf(p)}</option>)}</SelectField>
            <TextField label="Due date" type="date" value={setup.dueDate} onChange={(e) => change({ dueDate: e.target.value })} />
          </div>
          <div className="sheet-way">
            <Segmented label="How to bill" value={way} onChange={(w) => change({ way: w })} options={ways} />
            {way === 'meter' && <label className="inline-field">Price per {METER_UNIT[setup.kind]}<input className="input" type="number" inputMode="decimal" min="0" step="any" value={rate} onChange={(e) => change({ rate: e.target.value })} /></label>}
            {way === 'split' && <label className="inline-field">Total bill<input className="input" type="number" inputMode="decimal" min="0" step="any" value={setup.total} onChange={(e) => change({ total: e.target.value })} /></label>}
          </div>
          {failed && <Failed error={failed} retry={reload} />}
          {!failed && (!sheet || loading) && <Loading />}
          {sheet && !loading && (
            <ul className="sheet">
              {rows.map((r) => (
                <li key={r.lease}>
                  {way === 'split' && <input type="checkbox" aria-label={`Include ${r.unit.label}`} checked={!cells[r.lease]?.skip} onChange={(e) => type(r.lease, 'skip', !e.target.checked)} />}
                  <span className="sheet-who"><b>{r.unit.label}</b><small>{r.tenant.name}</small></span>
                  {way === 'meter' && <span className="sheet-read">
                    <label>Last<input className="input" type="number" inputMode="decimal" min="0" step="any" value={r.prev} onChange={(e) => type(r.lease, 'prev', e.target.value)} /></label>
                    <label>New<input className="input" type="number" inputMode="decimal" min="0" step="any" value={cells[r.lease]?.current ?? ''} onChange={(e) => type(r.lease, 'current', e.target.value)} /></label>
                  </span>}
                  {way === 'hand' && <span className="sheet-read"><label>Amount<input className="input" type="number" inputMode="decimal" min="0" step="any" value={cells[r.lease]?.amount ?? ''} onChange={(e) => type(r.lease, 'amount', e.target.value)} /></label></span>}
                  <span className="sheet-sum">{r.low ? <em>Lower than last</em> : <><b>{money(r.amount)}</b>{way === 'meter' && r.ready && <small>{r.used} {METER_UNIT[setup.kind]}</small>}</>}</span>
                </li>
              ))}
              {!rows.length && <li><span className="sheet-who"><b>Every home here is already billed</b><small>{BILLS[setup.kind][0]} for {monthOf(setup.period)}</small></span></li>}
            </ul>
          )}
          {sheet && rows.length > 0 && rows.length < sheet.rows.length && <p className="field-hint">{plural(sheet.rows.length - rows.length, 'home')} already billed for {monthOf(setup.period)}.</p>}
        </>
      )}
    </Modal>
  );
}
