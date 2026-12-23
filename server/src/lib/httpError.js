export class HttpError extends Error {
  // `fields` maps an input name to its problem, so a form can show it in the right place.
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}
