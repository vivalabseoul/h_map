// A class can be booked while it is open and its period has not ended (an empty end date means no end).
import type { Course } from '@/types';
import { todayKst } from './eventStatus';

export function isCourseBookable(course: Pick<Course, 'status' | 'endDate'>, today: string = todayKst()): boolean {
  if (course.status !== 'open') return false;
  const end = (course.endDate || '').split('T')[0];
  return !end || end >= today;
}
