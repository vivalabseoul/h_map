// A rating only means something once somebody has rated: with no reviews the stars and "0" are hidden everywhere.

export const hasReviews = (reviewCount: number | null | undefined): boolean => (reviewCount ?? 0) > 0;

/** "⭐ 4.5 (12)", or null when there is no review yet. */
export function ratingText(rating: number | null | undefined, reviewCount: number | null | undefined): string | null {
  if (!hasReviews(reviewCount)) return null;
  return `⭐ ${Number(rating ?? 0).toFixed(1).replace(/\.0$/, '')} (${reviewCount})`;
}
