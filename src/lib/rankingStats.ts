// ==========================================
// The admin ranking of studios, last 30 days: unique visitors, clicks and class requests as three separate columns
// (no combined score). Pure functions: counting requests out of inquiries and putting the three numbers on one row.
// ==========================================
import type { Workshop } from '@/types';
import { REQUEST_CATEGORY, parseRequestContent } from './workshopRequest';

export const RANKING_DAYS = 30;
/** Fewer different visitors than this in the period and the differences between studios mean little */
export const SMALL_SAMPLE_VISITORS = 30;

export interface PopularRow {
  workshop_id: string;
  unique_visitors: number;
  clicks: number;
}

export interface RankingRow {
  id: string;
  slug: string;
  name: Workshop['name'];
  region: string;
  uniqueVisitors: number;
  clicks: number;
  requests: number;
}

/** class requests per studio (by the studio_slug stored in the request), out of inquiry rows */
export function countRequestsBySlug(rows: { category: string; content: string }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) {
    if (row.category !== REQUEST_CATEGORY) continue;
    const request = parseRequestContent(row.content);
    if (!request || !request.studioSlug) continue;
    counts[request.studioSlug] = (counts[request.studioSlug] || 0) + 1;
  }
  return counts;
}

/** One row per studio with its three numbers, most different visitors first, then clicks, then requests. */
export function buildRankingRows(
  workshops: Pick<Workshop, 'id' | 'slug' | 'name' | 'region'>[],
  popular: PopularRow[],
  requestsBySlug: Record<string, number>,
): RankingRow[] {
  const byId = new Map(popular.map((p) => [p.workshop_id, p]));
  return workshops
    .map((w) => {
      const slug = w.slug || w.id;
      const p = byId.get(w.id);
      return {
        id: w.id,
        slug,
        name: w.name,
        region: String(w.region || ''),
        uniqueVisitors: Number(p?.unique_visitors) || 0,
        clicks: Number(p?.clicks) || 0,
        requests: requestsBySlug[slug] || requestsBySlug[w.id] || 0,
      };
    })
    .sort((a, b) => b.uniqueVisitors - a.uniqueVisitors || b.clicks - a.clicks || b.requests - a.requests);
}

export const isSmallSample = (uniqueVisitors: number): boolean => uniqueVisitors < SMALL_SAMPLE_VISITORS;
