import { cloneElement, useId } from 'react';

// A labelled input with its error or hint below, linked together for screen readers.
export default function Field({ label, error, hint, className = '', children }) {
  const id = useId();
  const note = error || hint;
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, { id, 'aria-invalid': Boolean(error), 'aria-describedby': note ? `${id}-note` : undefined })}
      {note && <small id={`${id}-note`} className={error ? 'field-error' : undefined} role={error ? 'alert' : undefined}>{note}</small>}
    </div>
  );
}
