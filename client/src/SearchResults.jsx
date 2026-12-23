import { useState } from 'react';
import Pager from './Pager.jsx';
import { CARDS_PER_PAGE, PolicyList, UserCard } from './UserCard.jsx';
import { usePaged } from './usePaged.js';

export default function SearchResults({ username }) {
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ username, page, limit: CARDS_PER_PAGE });
  const { loading, error, result } = usePaged(`/policies/search?${query}`);

  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {!result && !error && <p className="empty">Loading…</p>}
      {result && (
        <p className={result.total ? 'found' : 'empty'} role="status">
          {result.total
            ? `${result.total.toLocaleString()} ${result.total === 1 ? 'policy' : 'policies'} found`
            : 'No policies found for that name.'}
        </p>
      )}
      {result?.total > 0 && (
        <>
          <div className="users" aria-busy={loading}>
            {result.data.map((p) => (
              <UserCard key={p._id} name={p.user.firstName} email={p.user.email}>
                <PolicyList
                  policies={[{ ...p, category: p.category?.categoryName, company: p.company?.companyName, agent: p.agent?.name }]}
                />
              </UserCard>
            ))}
          </div>
          <Pager result={result} onPage={setPage} />
        </>
      )}
    </>
  );
}
