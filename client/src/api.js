export async function api(path, options) {
  let response;
  try {
    response = await fetch(`/api${path}`, options);
  } catch {
    throw new Error('The server cannot be reached. It may be restarting.');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    const error = new Error(body?.error ?? `Request failed (${response.status})`);
    error.fields = body?.fields;
    throw error;
  }
  return body;
}

// Sends a file and reports real progress: { stage: 'sending' | 'reading' | 'saving', done, total }.
// fetch cannot report how much has been sent, so this uses XMLHttpRequest.
export function uploadFile(file, onProgress) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  const body = new FormData();
  body.append('file', file);

  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    let finished = false;
    const poll = async () => {
      const { progress } = await api(`/upload/progress/${id}`).catch(() => ({}));
      if (finished) return;
      if (progress) onProgress({ stage: 'saving', ...progress });
      setTimeout(poll, 250);
    };
    request.upload.onprogress = (e) => onProgress({ stage: 'sending', done: e.loaded, total: e.total });
    request.upload.onload = () => {
      onProgress({ stage: 'reading' });
      poll();
    };
    request.onloadend = () => {
      finished = true;
      let result = null;
      try { result = JSON.parse(request.responseText); } catch { /* handled below */ }
      if (request.status === 200 && result) resolve(result);
      else if (result?.error) reject(new Error(result.error));
      else reject(new Error('The upload was interrupted. Upload the file again to add the remaining rows.'));
    };
    request.open('POST', `/api/upload?uploadId=${id}`);
    request.send(body);
  });
}

export const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium', timeZone: 'UTC' }) : '–';
