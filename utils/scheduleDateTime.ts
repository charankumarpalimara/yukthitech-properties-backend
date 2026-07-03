/**
 * Normalize scheduled publish time from admin (datetime-local or ISO).
 * Strings without timezone are treated as Asia/Kolkata wall time.
 */
function normalizeScheduledDate(value: unknown) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  const str = String(value).trim();
  if (!str) return null;

  if (/[zZ]$|[+-]\d{2}:\d{2}$/.test(str)) {
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (match) {
    const [, y, mo, d, h, mi] = match;
    const isoIst = `${y}-${mo}-${d}T${h}:${mi}:00+05:30`;
    const parsed = new Date(isoIst);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const fallback = new Date(str);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

module.exports = { normalizeScheduledDate };
