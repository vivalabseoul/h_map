// Daily counts for the admin dashboard.
// Days are Korea days (the same clock as the visitors), and every row is read:
// the database hands out at most 1000 rows per request, which used to cut a busy week short.

const KST_MS = 9 * 60 * 60 * 1000;
export const PAGE_SIZE = 1000;

/** The Korea day (YYYY-MM-DD) of a timestamp. */
export function kstDayOf(timestamp: string): string {
  return new Date(Date.parse(timestamp) + KST_MS).toISOString().slice(0, 10);
}

/** Every day from start to end, both included. */
export function daysBetween(start: string, end: string): string[] {
  const days: string[] = [];
  for (let t = Date.parse(`${start}T00:00:00Z`); t <= Date.parse(`${end}T00:00:00Z`); t += 24 * 60 * 60 * 1000) {
    days.push(new Date(t).toISOString().slice(0, 10));
  }
  return days;
}

/** The moment range that covers whole Korea days, for a query. */
export function kstRange(start: string, end: string): { from: string; to: string } {
  return { from: `${start}T00:00:00+09:00`, to: `${end}T23:59:59.999+09:00` };
}

export interface DailyViews {
  date: string;
  label: string;
  pv: number;
  uv: number;
}

/** Page views and distinct visitors per Korea day, newest day first. Days without views count as 0. */
export function groupPageViewsByDay(
  rows: { created_at: string; visitor_id: string }[],
  start: string,
  end: string,
): DailyViews[] {
  const grouped = new Map<string, { pv: number; visitors: Set<string> }>();
  for (const day of daysBetween(start, end)) grouped.set(day, { pv: 0, visitors: new Set() });
  for (const row of rows) {
    const day = kstDayOf(row.created_at);
    const entry = grouped.get(day);
    if (!entry) continue;
    entry.pv += 1;
    entry.visitors.add(row.visitor_id);
  }
  return [...grouped.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, v]) => ({ date, label: `${date.slice(5, 7)}/${date.slice(8, 10)}`, pv: v.pv, uv: v.visitors.size }));
}

/** Reads a query page by page until the last page is short. `page` must use a stable order (created_at, id). */
export async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  maxPages = 100,
): Promise<{ data: T[] | null; error: unknown }> {
  const all: T[] = [];
  for (let i = 0; i < maxPages; i++) {
    const { data, error } = await page(i * PAGE_SIZE, (i + 1) * PAGE_SIZE - 1);
    if (error || !data) return { data: null, error: error ?? new Error('no data') };
    all.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  return { data: all, error: null };
}
