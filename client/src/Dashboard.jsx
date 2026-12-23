import { useEffect, useState } from 'react';
import { api } from './api.js';

const TOP = 8;
const MONTHS = 24;
const plural = (count) => `${count.toLocaleString()} ${count === 1 ? 'policy' : 'policies'}`;
const monthName = (month, style) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString(undefined, { month: style, year: 'numeric', timeZone: 'UTC' });

// Keeps the largest groups and combines the rest, so the chart stays readable.
function topGroups(items) {
  if (items.length <= TOP + 1) return items;
  const rest = items.slice(TOP);
  return [...items.slice(0, TOP), { name: `${rest.length} others`, count: rest.reduce((sum, item) => sum + item.count, 0) }];
}

// Adds months that have no policies, so gaps in time are visible. Ends at the latest month.
function recentMonths(items) {
  if (!items.length) return [];
  const counts = new Map(items.map((item) => [item.month, item.count]));
  const months = [];
  const date = new Date(`${items.at(-1).month}-01T00:00:00Z`);
  while (months.length < MONTHS) {
    const month = date.toISOString().slice(0, 7);
    months.unshift({ month, count: counts.get(month) ?? 0 });
    if (month <= items[0].month) break;
    date.setUTCMonth(date.getUTCMonth() - 1);
  }
  return months;
}

function Bars({ title, items }) {
  const max = Math.max(...items.map((item) => item.count));
  return (
    <section className="card">
      <h2>{title}</h2>
      <ul className="bars">
        {items.map(({ name, count }) => (
          <li key={name}>
            <span>{name}</span>
            <span className="track" aria-hidden="true"><i style={{ width: `${(count / max) * 100}%` }} /></span>
            <span className="value">{count.toLocaleString()}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Months({ items }) {
  const [active, setActive] = useState(null);
  const max = Math.max(...items.map((item) => item.count));
  const peak = items.find((item) => item.count === max);
  const shown = active ?? peak;
  return (
    <section className="card">
      <header className="list-head">
        <h2>Policies by start month</h2>
        <p className="muted" aria-live="polite">
          {active ? '' : 'Highest: '}{monthName(shown.month, 'long')}, <strong>{plural(shown.count)}</strong>
        </p>
      </header>
      <div className="months" onMouseLeave={() => setActive(null)}>
        {items.map((item) => (
          <button
            key={item.month} className={item === shown ? 'on' : undefined}
            aria-label={`${monthName(item.month, 'long')}: ${plural(item.count)}`}
            onMouseEnter={() => setActive(item)} onFocus={() => setActive(item)} onBlur={() => setActive(null)}
          >
            <i style={{ height: `${(item.count / max) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="month-ends"><span>{monthName(items[0].month, 'short')}</span><span>{monthName(items.at(-1).month, 'short')}</span></div>
      <details>
        <summary>Show as a table</summary>
        <table>
          <thead><tr><th>Month</th><th>Policies</th></tr></thead>
          <tbody>{items.map((item) => <tr key={item.month}><td>{monthName(item.month, 'long')}</td><td>{item.count}</td></tr>)}</tbody>
        </table>
      </details>
    </section>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let active = true;
    api('/stats').then((next) => active && setStats(next), (e) => active && setError(e.message));
    return () => { active = false; };
  }, []);

  if (error) return <p className="error" role="alert">{error}</p>;
  if (!stats) return <p className="empty">Loading…</p>;
  if (!stats.totals.policies) return <p className="empty">No policies yet. Upload a file to see your numbers here.</p>;
  return (
    <>
      <dl className="card counts">
        {Object.entries(stats.totals).map(([name, count]) => (
          <div key={name}><dt>{name}</dt><dd>{count.toLocaleString()}</dd></div>
        ))}
      </dl>
      <Months items={recentMonths(stats.byMonth)} />
      <div className="columns">
        <Bars title="Policies by category" items={topGroups(stats.byCategory)} />
        <Bars title="Policies by agent" items={topGroups(stats.byAgent)} />
      </div>
    </>
  );
}
