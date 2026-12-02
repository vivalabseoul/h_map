import { describe, expect, it } from 'vitest';
import { hasReviews, ratingText } from '../rating';

describe('rating text', () => {
  it('hides the rating when there are no reviews', () => {
    expect(ratingText(0, 0)).toBeNull();
    expect(ratingText(4.5, 0)).toBeNull();
    expect(ratingText(5, null)).toBeNull();
    expect(ratingText(undefined, undefined)).toBeNull();
    expect(hasReviews(0)).toBe(false);
    expect(hasReviews(undefined)).toBe(false);
  });

  it('shows stars, the average and the number of reviews once there is a review', () => {
    expect(ratingText(4.5, 12)).toBe('⭐ 4.5 (12)');
    expect(ratingText(5, 1)).toBe('⭐ 5 (1)');
    expect(ratingText(3.333, 3)).toBe('⭐ 3.3 (3)');
    expect(hasReviews(1)).toBe(true);
  });
});
