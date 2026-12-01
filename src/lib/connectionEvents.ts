// ==========================================
// Connection events: how often visitors move between festivals and studios, and use the course map.
// Only the kind of event, the two places (festival / studio ids, never a person) and the language are sent.
// The database function (scripts/connections.sql) validates everything again and stores no IP or user id.
// ==========================================
import { supabase, isSupabaseConfigured } from './supabase';
import type { CourseStopKind } from './courseRoute';

export type ConnectionEventType = 'nearby_click' | 'course_map_open' | 'course_map_directions';

export interface ConnectionEvent {
  type: ConnectionEventType;
  from: { kind: CourseStopKind; id: string };
  to?: { kind: CourseStopKind; id: string };
  locale: string;
}

/** One report per visit: the same event on the same places is not sent twice in a browser session. */
export const connectionEventKey = (e: ConnectionEvent): string =>
  `ce:${e.type}:${e.from.kind}:${e.from.id}:${e.to ? `${e.to.kind}:${e.to.id}` : '-'}`;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Fire and forget: a failure here must never get in the visitor's way. */
export function recordConnectionEvent(event: ConnectionEvent): void {
  if (typeof window === 'undefined' || !supabase || !isSupabaseConfigured) return;
  if (!UUID_RE.test(event.from.id) || (event.to && !UUID_RE.test(event.to.id))) return;

  try {
    const key = connectionEventKey(event);
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, '1');
  } catch {
    // sessionStorage can be blocked; sending is still fine, it just cannot be de-duplicated
  }

  void Promise.resolve(
    supabase.rpc('record_connection_event', {
      p_type: event.type,
      p_from_kind: event.from.kind,
      p_from_id: event.from.id,
      p_to_kind: event.to?.kind ?? null,
      p_to_id: event.to?.id ?? null,
      p_locale: event.locale,
    }),
  ).catch(() => undefined);
}
