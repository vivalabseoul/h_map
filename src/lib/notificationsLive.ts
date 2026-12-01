// ==========================================
// Live notifications while the app or site is open.
// No database change is needed: the list is simply asked for again every so often, when the screen comes back
// to the front, and when the Android app returns from the background.
// ==========================================
import { supabase, isSupabaseConfigured } from './supabase';
import type { AppNotification } from '@/types';

/** How often the list is refreshed while the screen is visible. */
export const NOTIFICATION_POLL_MS = 30_000;
/** How many of the newest notifications the bell keeps. */
export const NOTIFICATION_LIMIT = 50;
/** How long the pop-up for a new notification stays. */
export const NEW_NOTIFICATION_TOAST_MS = 6_000;

/** The newest notifications of one user, newest first. */
export async function getRecentNotifications(userId: string, limit: number = NOTIFICATION_LIMIT): Promise<AppNotification[]> {
  if (!supabase || !isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error || !data) return [];

  return data.map((d) => ({
    id: d.id,
    userId: d.user_id,
    title: d.title,
    message: d.message,
    linkUrl: d.link_url,
    isRead: d.is_read,
    createdAt: d.created_at,
  }));
}

/**
 * Notifications that arrived since the last look: unread ones whose id was not known before.
 * The very first load (nothing known yet) reports nothing, so opening the app does not pop up old notifications.
 */
export function findNewNotifications(
  known: ReadonlySet<string> | null,
  list: readonly AppNotification[],
): AppNotification[] {
  if (known === null) return [];
  return list
    .filter((n) => !n.isRead && !known.has(n.id))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export const countUnread = (list: readonly AppNotification[]): number => list.filter((n) => !n.isRead).length;

/** Text of the pop-up for a new notification. */
export const toastText = (n: Pick<AppNotification, 'title' | 'message'>): string =>
  n.message ? `${n.title} — ${n.message}` : n.title;
