// Sending the file fills the first fifth of the bar and saving rows fills the rest.
const SENDING_SHARE = 20;

function describe({ stage, done, total }) {
  if (stage === 'sending') return { label: 'Sending file', percent: (done / total) * SENDING_SHARE };
  if (stage === 'reading') return { label: 'Checking rows', percent: SENDING_SHARE };
  return {
    label: `${done.toLocaleString()} of ${total.toLocaleString()} rows done`,
    percent: SENDING_SHARE + (done / total) * (100 - SENDING_SHARE),
  };
}

export default function UploadProgress({ progress }) {
  const { label, percent } = describe(progress);
  const rounded = Math.round(percent);
  return (
    <div className="progress">
      <p><span>{label}</span><strong>{rounded}%</strong></p>
      <div className="bar" role="progressbar" aria-label="Upload progress" aria-valuenow={rounded} aria-valuemin="0" aria-valuemax="100" aria-valuetext={`${rounded}%, ${label}`}>
        <i style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
