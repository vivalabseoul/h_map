// A class can be booked while it is open and its period has not ended (an empty end date means no end).
import type { Course } from '@/types';
import { todayKst } from './eventStatus';

export function isCourseBookable(course: Pick<Course, 'status' | 'endDate'>, today: string = todayKst()): boolean {
  if (course.status !== 'open') return false;
  const end = (course.endDate || '').split('T')[0];
  return !end || end >= today;
}

/**
 * The booking link an instructor saved for a class (Instagram, a reservation page, ...).
 * Adds https:// when it was typed without a scheme and refuses anything that is not http(s) (e.g. javascript:).
 */
export function normalizeExternalLink(link?: string | null): string | null {
  const raw = (link || '').trim();
  if (!raw) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw.replace(/^\/+/, '')}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}
