export class HttpError extends Error {
  // `fields` maps an input name to its problem, so a form can show it in the right place.
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export function throwIfInvalid(fields) {
  const messages = Object.values(fields);
  if (messages.length) throw new HttpError(400, messages.join('. '), fields);
}
