import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isValidPhone, PHONE_MAX_DIGITS, PHONE_MAX_LENGTH, PHONE_MIN_DIGITS, PHONE_PATTERN } from '../phone';

describe('isValidPhone', () => {
  it.each(['010-1234-5678', '+81 90-1234-5678', '+1 (403) 555-0123', '01012345678'])('accepts %j', (v) => {
    expect(isValidPhone(v)).toBe(true);
  });

  it.each(['abcde', '123', '', '   ', '010+1234-5678', '++82 10 1234 5678', '1234567890123456', '010.1234.5678'])(
    'rejects %j',
    (v) => {
      expect(isValidPhone(v)).toBe(false);
    },
  );
});

describe('the database checks the same rule', () => {
  it.each(['scripts/booking_rpc.sql', 'scripts/booking_phone_check.sql'])('%s', (file) => {
    const sql = readFileSync(file, 'utf-8');
    expect(sql).toContain(`p_phone !~ '${PHONE_PATTERN.source}'`);
    expect(sql).toContain(`char_length(p_phone) > ${PHONE_MAX_LENGTH}`);
    expect(sql).toContain(`NOT BETWEEN ${PHONE_MIN_DIGITS} AND ${PHONE_MAX_DIGITS}`);
  });
});
