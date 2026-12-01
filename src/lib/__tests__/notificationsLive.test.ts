import { describe, expect, it } from 'vitest';
import { countUnread, findNewNotifications, toastText } from '../notificationsLive';
import type { AppNotification } from '@/types';

const note = (id: string, createdAt: string, isRead = false): AppNotification => ({
  id,
  userId: 'u1',
  title: `title ${id}`,
  message: `message ${id}`,
  linkUrl: '/my/bookings',
  isRead,
  createdAt,
});

describe('findNewNotifications', () => {
  const list = [note('c', '2026-12-01T10:03:00Z'), note('b', '2026-12-01T10:02:00Z'), note('a', '2026-12-01T10:01:00Z', true)];

  it('reports nothing on the first load, so old notifications do not pop up when the app opens', () => {
    expect(findNewNotifications(null, list)).toEqual([]);
  });

  it('reports unread notifications that were not known before, newest first', () => {
    const arrived = findNewNotifications(new Set(['a']), list);
    expect(arrived.map((n) => n.id)).toEqual(['c', 'b']);
  });

  it('reports nothing when everything is already known', () => {
    expect(findNewNotifications(new Set(['a', 'b', 'c']), list)).toEqual([]);
  });

  it('ignores a new notification that is already read', () => {
    expect(findNewNotifications(new Set(), [note('x', '2026-12-01T10:00:00Z', true)])).toEqual([]);
  });

  it('handles an empty list', () => {
    expect(findNewNotifications(new Set(['a']), [])).toEqual([]);
  });
});

describe('countUnread and toastText', () => {
  it('counts the unread ones', () => {
    expect(countUnread([note('a', '2026-12-01T10:00:00Z'), note('b', '2026-12-01T10:00:00Z', true)])).toBe(1);
    expect(countUnread([])).toBe(0);
  });

  it('joins title and message, or shows the title alone', () => {
    expect(toastText({ title: '새로운 예약 신청', message: '앨리스님이 예약을 신청했습니다.' })).toBe('새로운 예약 신청 — 앨리스님이 예약을 신청했습니다.');
    expect(toastText({ title: '새로운 예약 신청', message: '' })).toBe('새로운 예약 신청');
  });
});
