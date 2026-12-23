export default function Pager({ result, onPage }) {
  const { page, limit, total } = result;
  const pages = Math.ceil(total / limit);
  if (pages <= 1) return null;
  const go = (next) => {
    onPage(next);
    window.scrollTo(0, 0);
  };
  return (
    <div className="pager">
      <button disabled={page <= 1} onClick={() => go(page - 1)}>Previous</button>
      <span>Page {page} of {pages}</span>
      <button disabled={page >= pages} onClick={() => go(page + 1)}>Next</button>
    </div>
  );
}
