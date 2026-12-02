import { describe, expect, it } from 'vitest';
import { buildClaimContent } from '../ClaimWorkshop';

describe('buildClaimContent', () => {
  it('lists the studio, who asks and how to reach them, one item per line', () => {
    const text = buildClaimContent({
      studioId: 'w1',
      studioName: '루낭트 스튜디오',
      studioUrl: 'https://www.artflowmap.com/ko/workshops/lunant-studio-5a3df5d8',
      requesterName: '김사장',
      contact: 'owner@example.com / 010-1234-5678',
      message: '대표입니다',
    });
    const lines = text.split('\n');
    expect(lines).toHaveLength(6);
    expect(lines[0]).toBe('공방: 루낭트 스튜디오');
    expect(lines[2]).toContain('/workshops/lunant-studio-5a3df5d8');
    expect(lines[4]).toContain('owner@example.com');
    expect(lines[5]).toBe('메시지: 대표입니다');
  });

  it('marks an empty message', () => {
    expect(buildClaimContent({ studioId: 'w', studioName: 'n', studioUrl: 'u', requesterName: 'r', contact: 'c', message: '' })).toContain('메시지: (없음)');
  });
});
