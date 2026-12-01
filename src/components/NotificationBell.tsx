'use client';
import React, { useState, useEffect, useRef } from 'react';
import { Bell } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { useNotifications } from '@/hooks/useNotifications';
import { NEW_NOTIFICATION_TOAST_MS, toastText } from '@/lib/notificationsLive';
import type { AppNotification } from '@/types';
import Toast from './Toast';
import styles from './Header.module.css';

const LOCALES = ['ko', 'en', 'ja', 'zh'];

/** "/my/bookings" -> "/ko/my/bookings"; an already localized path is kept. */
function localizedHref(link: string | undefined | null, locale: string): string | null {
  if (!link || !link.startsWith('/') || link.startsWith('//')) return null;
  const first = link.split('/')[1];
  return LOCALES.includes(first) ? link : `/${locale}${link === '/' ? '' : link}`;
}

export default function NotificationBell() {
  const { user } = useAuth();
  const { locale } = useLanguage();
  const { notifications, unreadCount, latestNew, dismissLatestNew, markRead } = useNotifications(user?.id);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Mark it read first, then go: the page is loaded afresh, which would cancel a request still in flight
  const open = async (event: React.MouseEvent, notification: AppNotification) => {
    event.preventDefault();
    const href = localizedHref(notification.linkUrl, locale);
    setIsOpen(false);
    if (!notification.isRead) {
      try {
        await markRead(notification.id);
      } catch {
        // going to the page matters more than the read mark
      }
    }
    if (href) window.location.assign(href);
  };

  if (!user) return null;

  return (
    <div className={styles.notificationWrapper} ref={dropdownRef}>
      <button
        className={styles.bellButton}
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Notifications"
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className={styles.notificationBadge}>{unreadCount}</span>
        )}
      </button>

      {isOpen && (
        <div className={styles.notificationDropdown}>
          <div className={styles.notificationHeader}>
            <h4>알림 (Notifications)</h4>
          </div>
          <div className={styles.notificationList}>
            {notifications.length === 0 ? (
              <div className={styles.emptyNotification}>새로운 알림이 없습니다.</div>
            ) : (
              notifications.map((notification) => (
                <a
                  key={notification.id}
                  href={localizedHref(notification.linkUrl, locale) || '#'}
                  className={`${styles.notificationItem} ${!notification.isRead ? styles.unread : ''}`}
                  onClick={(e) => open(e, notification)}
                >
                  <div className={styles.notificationTitle}>{notification.title}</div>
                  <div className={styles.notificationMessage}>{notification.message}</div>
                  <div className={styles.notificationTime}>
                    {new Date(notification.createdAt).toLocaleDateString()}
                  </div>
                </a>
              ))
            )}
          </div>
        </div>
      )}

      {latestNew && !isOpen && (
        <Toast
          type="info"
          message={toastText(latestNew)}
          duration={NEW_NOTIFICATION_TOAST_MS}
          onClose={dismissLatestNew}
        />
      )}
    </div>
  );
}
