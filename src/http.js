/** An error that is safe to show to the user. `field` names the form input it belongs to. */
export class HttpError extends Error {
  constructor(status, message, field) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

/** Reads a trimmed string from the request body and checks its length. */
export function readText(body, field, { label, min = 1, max }) {
  const raw = body?.[field] ?? '';
  if (typeof raw !== 'string') throw new HttpError(400, `${label} must be text.`, field);

  const value = raw.trim();
  if (value.length < min) {
    throw new HttpError(400, min === 1 ? `${label} can't be empty.` : `${label} needs at least ${min} characters.`, field);
  }
  if (value.length > max) throw new HttpError(400, `${label} can be at most ${max} characters.`, field);
  return value;
}

/** Reads a positive whole number from a URL, or throws 404. */
export function readId(value, label) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new HttpError(404, `${label} not found.`);
  return id;
}
