import { describe, expect, it } from 'vitest';
import { getEventBadge, getEventStatus, isEventVisible } from '../eventStatus';

const TODAY = '2026-12-01';

describe('getEventStatus', () => {
  it('treats a date without a readable day as permanent', () => {
    expect(getEventStatus('', TODAY)).toBe('permanent');
    expect(getEventStatus('상시', TODAY)).toBe('permanent');
  });

  it('classifies single days and ranges', () => {
    expect(getEventStatus('2026-12-01', TODAY)).toBe('ongoing');
    expect(getEventStatus('2026-11-28 ~ 2026-12-03', TODAY)).toBe('ongoing');
    expect(getEventStatus('2026-12-10 ~ 2026-12-12', TODAY)).toBe('upcoming');
    expect(getEventStatus('2026-11-20 ~ 2026-11-25', TODAY)).toBe('ended');
  });

  it('treats a year-round programme (300+ days, already running) as permanent', () => {
    expect(getEventStatus('2026-01-01 ~ 2026-12-31', TODAY)).toBe('permanent');
  });

  it('keeps a long event that has already ended as ended, and one that has not started as upcoming', () => {
    expect(getEventStatus('2025-01-01 ~ 2025-12-31', TODAY)).toBe('ended');
    expect(getEventStatus('2027-01-01 ~ 2027-12-31', TODAY)).toBe('upcoming');
  });

  it('keeps a short or medium event as limited-time', () => {
    expect(getEventStatus('2026-10-01 ~ 2027-03-01', TODAY)).toBe('ongoing');
  });
});

describe('isEventVisible', () => {
  it('hides ended and switched-off events only', () => {
    expect(isEventVisible({ date: '2026-12-05', status: 'active' }, TODAY)).toBe(true);
    expect(isEventVisible({ date: '상시' }, TODAY)).toBe(true);
    expect(isEventVisible({ date: '2026-11-01', status: 'active' }, TODAY)).toBe(false);
    expect(isEventVisible({ date: '2026-12-05', status: 'inactive' }, TODAY)).toBe(false);
  });
});

describe('getEventBadge', () => {
  it('labels permanent events in every language', () => {
    expect(getEventBadge('', 'ko', TODAY)?.label).toBe('상시 운영');
    expect(getEventBadge('', 'en', TODAY)?.label).toBe('Open year-round');
    expect(getEventBadge('', 'ja', TODAY)?.label).toBe('常時開催');
    expect(getEventBadge('', 'zh', TODAY)?.label).toBe('常年开放');
  });

  it('warns when a multi-day event is about to end', () => {
    expect(getEventBadge('2026-11-28 ~ 2026-12-02', 'ko', TODAY)).toEqual({ tone: 'soon', label: '종료 D-1' });
  });
});
