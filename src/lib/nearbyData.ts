// Data lookups behind the "nearby" sections.
import { supabase, isSupabaseConfigured } from './supabase';
import { isCourseBookable } from './courseStatus';

/**
 * Which of these studios have at least one class that can be booked right now?
 * One query for all ids; private classes are ignored.
 */
export async function getBookableWorkshopIds(workshopIds: string[]): Promise<Set<string>> {
  const ids = Array.from(new Set(workshopIds)).filter(Boolean);
  if (!supabase || !isSupabaseConfigured || ids.length === 0) return new Set();

  const { data, error } = await supabase
    .from('courses')
    .select('workshop_id, status, end_date')
    .in('workshop_id', ids)
    .eq('status', 'open')
    .eq('is_private', false);
  if (error || !data) return new Set();

  return new Set(
    data
      .filter((c) => isCourseBookable({ status: c.status, endDate: c.end_date ?? undefined }))
      .map((c) => c.workshop_id as string),
  );
}
