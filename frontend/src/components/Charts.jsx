import { useEffect, useRef, useState } from 'react';

function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, []);
  return [ref, width];
}
function niceMax(max) {
  if (max <= 4) return 4;
  const unit = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 8, 10].map((s) => s * unit).find((n) => n >= max);
}

// Ranked bars with the value printed at the end of each row.
export function Bars({ rows, format, tone }) {
  const top = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className={`bars ${tone ? `bars-${tone}` : ''}`}>
      {rows.map((r) => (
        <li key={r.key}>
          <div><span>{r.label}{r.note && <small>{r.note}</small>}</span><b>{format(r.value)}</b></div>
          <i>{r.value > 0 && <em style={{ width: `${(r.value / top) * 100}%` }} />}</i>
        </li>
      ))}
    </ul>
  );
}

// Two columns side by side for each month, on one axis. rows: [{ key, label, long, a, b }]
export function PairColumns({ rows, names, format, axis, height = 260 }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const top = niceMax(Math.max(0, ...rows.flatMap((r) => [r.a, r.b])));
  const pad = { left: 74, right: 4, top: 12, bottom: 28 };
  const plotW = Math.max(width - pad.left - pad.right, 1);
  const plotH = height - pad.top - pad.bottom;
  const slot = plotW / rows.length;
  const bar = Math.min(20, Math.max((slot - 8) / 2 - 1, 2));
  const every = Math.ceil(rows.length / Math.max(Math.floor(plotW / 44), 1));
  const y = (v) => pad.top + plotH - (v / top) * plotH;
  const move = (e) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left - pad.left;
    setHover(x < 0 ? null : Math.min(rows.length - 1, Math.floor(x / slot)));
  };
  const column = (value, x, name) => {
    const h = (value / top) * plotH;
    const r = Math.min(4, h, bar / 2);
    return h > 0 && <path className={`mark ${name}`} d={`M${x},${pad.top + plotH} v${-(h - r)} q0,${-r} ${r},${-r} h${bar - 2 * r} q${r},0 ${r},${r} v${h - r} z`} />;
  };
  const active = hover === null ? null : rows[hover];
  return (
    <div className="chart" ref={ref}>
      <ul className="legend"><li><i className="mark-a" />{names[0]}</li><li><i className="mark-b" />{names[1]}</li></ul>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={`${names[0]} and ${names[1]} each month`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => <g key={f}><line className="grid" x1={pad.left} x2={width - pad.right} y1={y(top * f)} y2={y(top * f)} /><text className="tick" x={pad.left - 8} y={y(top * f) + 4} textAnchor="end">{axis(top * f)}</text></g>)}
          {rows.map((r, i) => {
            const mid = pad.left + slot * (i + 0.5);
            return <g key={r.key} className={hover === null || hover === i ? '' : 'is-off'}>{column(r.a, mid - bar - 1, 'mark-a')}{column(r.b, mid + 1, 'mark-b')}{(rows.length - 1 - i) % every === 0 && <text className="tick" x={mid} y={height - 8} textAnchor="middle">{r.label}</text>}</g>;
          })}
        </svg>
      )}
      {active && <div className="tip" style={{ left: Math.min(Math.max(pad.left + slot * (hover + 0.5), 90), width - 90), top: 24 }}><span>{active.long}</span><b>{names[0]} {format(active.a)}</b><b>{names[1]} {format(active.b)}</b></div>}
      <div className="sr-only"><table><caption>{names[0]} and {names[1]} each month</caption><tbody>{rows.map((r) => <tr key={r.key}><th scope="row">{r.long}</th><td>{format(r.a)}</td><td>{format(r.b)}</td></tr>)}</tbody></table></div>
    </div>
  );
}
