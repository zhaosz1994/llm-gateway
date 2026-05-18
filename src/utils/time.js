const BEIJING_OFFSET_MS = 8 * 3600000;

export function toBeijingTime(date) {
  const beijingMs = date.getTime() + BEIJING_OFFSET_MS;
  const beijing = new Date(beijingMs);
  const y = beijing.getUTCFullYear();
  const m = String(beijing.getUTCMonth() + 1).padStart(2, '0');
  const d = String(beijing.getUTCDate()).padStart(2, '0');
  const h = String(beijing.getUTCHours()).padStart(2, '0');
  const min = String(beijing.getUTCMinutes()).padStart(2, '0');
  const s = String(beijing.getUTCSeconds()).padStart(2, '0');
  return `${y}-${m}-${d} ${h}:${min}:${s}`;
}

export function toBeijingDate(date) {
  const beijingMs = date.getTime() + BEIJING_OFFSET_MS;
  const beijing = new Date(beijingMs);
  const y = beijing.getUTCFullYear();
  const m = String(beijing.getUTCMonth() + 1).padStart(2, '0');
  const d = String(beijing.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function beijingTimeAddHours(beijingStr, hours) {
  const [datePart, timePart] = beijingStr.split(' ');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hour, minute, second] = (timePart || '00:00:00').split(':').map(Number);
  const utcInstant = Date.UTC(year, month - 1, day, hour - 8, minute, second || 0);
  const newInstant = utcInstant + hours * 3600000;
  return toBeijingTime(new Date(newInstant));
}
