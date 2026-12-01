'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { markNotificationAsRead } from '@/lib/database';
import { NOTIFICATIONS_REFRESH_EVENT } from '@/lib/push';
import {
  NOTIFICATION_POLL_MS,
  countUnread,
  findNewNotifications,
  getRecentNotifications,
} from '@/lib/notificationsLive';
import type { AppNotification } from '@/types';

/**
 * The signed-in user's notifications, kept fresh while the screen is open:
 * every 30 seconds, when the page becomes visible again and when the Android app comes back to the front.
 * `latestNew` is the newest notification that arrived since the first load (for a pop-up).
 */
export function useNotifications(userId: string | undefined) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [latestNew, setLatestNew] = useState<AppNotification | null>(null);
  const known = useRef<Set<string> | null>(null);

  const refresh = useCallback((): Promise<void> => {
    if (!userId) return Promise.resolve();
    return getRecentNotifications(userId).then((list) => {
      const arrived = findNewNotifications(known.current, list);
      known.current = new Set(list.map((n) => n.id));
      setNotifications(list);
      if (arrived.length > 0) setLatestNew(arrived[0]);
    });
  }, [userId]);

  useEffect(() => {
    known.current = null; // a different user (or logout): the next load is a first load again
    if (!userId) return;

    let cancelled = false;
    const refreshIfVisible = () => {
      if (!cancelled && document.visibilityState === 'visible') void refresh();
    };

    void refresh();
    const timer = window.setInterval(refreshIfVisible, NOTIFICATION_POLL_MS);
    document.addEventListener('visibilitychange', refreshIfVisible);
    window.addEventListener('focus', refreshIfVisible);
    // a push arrived while the app is open
    window.addEventListener(NOTIFICATIONS_REFRESH_EVENT, refreshIfVisible);

    // The Android app: coming back from the background counts as "the screen is back"
    let appListener: PluginListenerHandle | undefined;
    if (Capacitor.isNativePlatform()) {
      App.addListener('appStateChange', ({ isActive }) => {
        if (isActive) refreshIfVisible();
      })
        .then((handle) => {
          if (cancelled) void handle.remove();
          else appListener = handle;
        })
        .catch(() => undefined);
    }

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshIfVisible);
      window.removeEventListener('focus', refreshIfVisible);
      window.removeEventListener(NOTIFICATIONS_REFRESH_EVENT, refreshIfVisible);
      void appListener?.remove();
    };
  }, [userId, refresh]);

  const markRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    await markNotificationAsRead(id);
  }, []);

  return {
    notifications,
    unreadCount: countUnread(notifications),
    latestNew,
    dismissLatestNew: useCallback(() => setLatestNew(null), []),
    markRead,
    refresh,
  };
}
