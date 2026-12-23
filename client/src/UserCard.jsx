import { formatDate } from './api.js';

export const CARDS_PER_PAGE = 18; // fills complete rows in both the 2 and 3 column layouts

const initials = (name) => name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

export function PolicyList({ policies }) {
  return (
    <ul>
      {policies.map((p) => (
        <li key={p._id}>
          <span className="tag">{p.category}</span>
          <p>{p.company}</p>
          <code>{p.policyNumber}</code>
          <small>{formatDate(p.startDate)} to {formatDate(p.endDate)}</small>
          {p.agent && <small>Agent: {p.agent}</small>}
        </li>
      ))}
    </ul>
  );
}

export function UserCard({ name, email, note, children }) {
  return (
    <article className="card user">
      <header>
        <span className="avatar" aria-hidden="true">{initials(name)}</span>
        <div className="who"><h2>{name}</h2><small>{email}</small></div>
        {note && <span className="count">{note}</span>}
      </header>
      {children}
    </article>
  );
}
