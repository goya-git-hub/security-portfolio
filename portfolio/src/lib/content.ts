const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
// Links may point to a section of this page or to the public GitHub account.
// The path may hold printable ASCII only, without quotes.
export const ALLOWED_HREF = /^(#[a-z0-9-]+|https:\/\/github\.com\/goya-git-hub(\/[\x21\x23-\x26\x28-\x7e]*)?)$/;
/** True for a YYYY-MM-DD string that names a real calendar day. */
export function isDate(iso: string): boolean {
  if (!ISO_DATE.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parts(iso: string): [number, number, number] {
  const [y, m, d] = iso.split('-').map(Number);
  return [y, m, d];
}

/** Calendar month, without implying an exact day. */
export function monthYear(iso: string): string {
  if (!isDate(iso + '-01')) throw new Error('Expected a calendar month (YYYY-MM)');
  const [year, month] = iso.split('-');
  return MONTHS[Number(month) - 1] + ' ' + year;
}

/** "2026-12-11" → "Dec 11, 2026" */
export function longDate(iso: string): string {
  const [y, m, d] = parts(iso);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

/** "2026-10-14" → "Oct 14" */
export function shortDate(iso: string): string {
  const [, m, d] = parts(iso);
  return `${MONTHS[m - 1]} ${d}`;
}

/** ["A", "B", "C"] → "A, B and C" */
export function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
