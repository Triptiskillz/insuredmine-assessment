import { useState } from 'react';
import Pager from './Pager.jsx';
import { CARDS_PER_PAGE, PolicyList, UserCard } from './UserCard.jsx';
import { usePaged } from './usePaged.js';

const VISIBLE_POLICIES = 2;
const countPolicies = (count) => `${count} ${count === 1 ? 'policy' : 'policies'}`;

export default function UserList() {
  const [page, setPage] = useState(1);
  const { loading, error, result } = usePaged(`/policies/aggregate?page=${page}&limit=${CARDS_PER_PAGE}`);

  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {!result && !error && <p className="empty">Loading…</p>}
      {result?.total === 0 && <p className="empty">No policies yet. Upload a file first.</p>}
      {result?.total > 0 && (
        <>
          <p className="found">{result.total.toLocaleString()} users</p>
          <div className="users" aria-busy={loading}>
            {result.data.map((user) => {
              const more = user.policies.slice(VISIBLE_POLICIES);
              return (
                <UserCard key={user.userId} name={user.firstName} email={user.email} note={countPolicies(user.policyCount)}>
                  <PolicyList policies={user.policies.slice(0, VISIBLE_POLICIES)} />
                  {more.length > 0 && (
                    <details>
                      <summary>{more.length} more {more.length === 1 ? 'policy' : 'policies'}</summary>
                      <PolicyList policies={more} />
                    </details>
                  )}
                </UserCard>
              );
            })}
          </div>
          <Pager result={result} onPage={setPage} />
        </>
      )}
    </>
  );
}
