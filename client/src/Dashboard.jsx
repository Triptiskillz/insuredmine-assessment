import { useEffect, useState } from 'react';
import { api } from './api.js';
import Icon from './Icon.jsx';

const TOP = 8;
const MONTHS = 24;
const TOTALS = [
  ['users', 'Users', 'users'],
  ['carriers', 'Carriers', 'building'],
  ['categories', 'Categories', 'tag'],
  ['agents', 'Agents', 'briefcase'],
];
const plural = (count) => `${count.toLocaleString()} ${count === 1 ? 'policy' : 'policies'}`;
const monthName = (month, style) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en', { month: style, year: 'numeric', timeZone: 'UTC' });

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

// Round axis values from 0 to above the largest count, leaving room for its note, in steps of 1, 2 or 5 × 10ⁿ.
function axisTicks(max) {
  const rough = Math.max(max / 4, 1);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].find((n) => n * power >= rough) * power;
  return Array.from({ length: Math.floor(max / step) + 2 }, (_, i) => i * step);
}

function share(count, total) {
  const percent = Math.round((count / total) * 100);
  return percent ? `${percent}%` : '<1%';
}

// Each group's count, with a bar showing its share of all policies.
function Shares({ title, items, total, className }) {
  const [all, setAll] = useState(false);
  const top = topGroups(items);
  return (
    <section className={`card ${className}`}>
      <header className="list-head">
        <h2>{title}</h2>
        {top.length < items.length && (
          <button className="link" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? 'Show fewer' : `Show all ${items.length}`}
          </button>
        )}
      </header>
      <ul className="shares">
        {(all ? items : top).map(({ name, count }) => (
          <li key={name}>
            <p><span>{name}</span><strong>{count.toLocaleString()}</strong><small>{share(count, total)}</small></p>
            <span className="meter" aria-hidden="true"><i style={{ width: `${(count / total) * 100}%` }} /></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Months({ items, total }) {
  const [active, setActive] = useState(null);
  const max = Math.max(...items.map((item) => item.count));
  const ticks = axisTicks(max);
  const height = (count) => `${(count / ticks.at(-1)) * 100}%`;
  const labelEvery = Math.ceil(items.length / 9);
  // Until a month is hovered or focused, the note sits on the busiest one.
  const noted = active ?? items.findIndex((item) => item.count === max);
  const position = (noted + 0.5) / items.length;
  return (
    <section className="card hero">
      <header>
        <h2>Total policies</h2>
        <p className="hero-number">{total.toLocaleString()}</p>
        <p className="muted">By start month, {monthName(items[0].month, 'short')} to {monthName(items.at(-1).month, 'short')}</p>
      </header>
      <div className="plot">
        {ticks.map((tick) => (
          <div key={tick} className="tick" style={{ bottom: height(tick) }} aria-hidden="true"><span>{tick.toLocaleString()}</span></div>
        ))}
        <div className="months" onMouseLeave={() => setActive(null)}>
          {items.map((item, i) => (
            <button
              key={item.month} aria-label={`${monthName(item.month, 'long')}: ${plural(item.count)}`}
              onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
            >
              <i style={{ height: height(item.count) }} />
            </button>
          ))}
          {/* Shifting by its own position keeps the note inside the chart at both ends. */}
          <p
            className="note" aria-hidden="true"
            style={{ left: `${position * 100}%`, bottom: height(items[noted].count), transform: `translateX(${-position * 100}%)` }}
          >
            <strong>{plural(items[noted].count)}</strong> {monthName(items[noted].month, 'short')}
          </p>
        </div>
      </div>
      <div className="month-labels" aria-hidden="true">
        {items.map(({ month }, i) => {
          const showYear = i === 0 || month.slice(0, 4) !== items[i - labelEvery]?.month.slice(0, 4);
          return (
            <span key={month}>
              {i % labelEvery === 0 && <b>{monthName(month, 'short').split(' ')[0]}{showYear && <small>{month.slice(0, 4)}</small>}</b>}
            </span>
          );
        })}
      </div>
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
  const { policies } = stats.totals;
  if (!policies) return <p className="empty">No policies yet. Upload a file to see your numbers here.</p>;
  return (
    <>
      <div className="overview">
        <Months items={recentMonths(stats.byMonth)} total={policies} />
        <div className="side">
          <dl className="totals">
            {TOTALS.map(([key, label, icon]) => (
              <div key={key} className="card">
                <Icon name={icon} />
                <dt>{label}</dt>
                <dd>{stats.totals[key].toLocaleString()}</dd>
              </div>
            ))}
          </dl>
          <Shares title="Policies by agent" items={stats.byAgent} total={policies} className="by-agent" />
        </div>
      </div>
      <Shares title="Policies by category" items={stats.byCategory} total={policies} className="by-category" />
    </>
  );
}
