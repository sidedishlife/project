import { describe, it, expect } from 'vitest';
import { recordDay, mergedHistory, streaks, bars, breakdown, amount, KEEP_DAYS } from './journal';

const t = (k: string) => Date.parse(`${k}T12:00:00+09:00`);

describe('모험 일지', () => {
  it('오늘 기록은 줄지 않고, 오래된 날은 잘림', () => {
    let h = recordDay(undefined, '2026-12-05', { c: 1, r: 3, s: 1 });
    h = recordDay(h, '2026-12-05', { c: 1, r: 2, s: 0 }); // 날이 바뀌기 전 다시 저장해도 최댓값 유지
    expect(h['2026-12-05']).toEqual({ c: 1, r: 3, s: 1, m: 0 });
    h = recordDay({ '2020-01-01': { c: 1, r: 0, s: 0, m: 0 }, ...h }, '2026-12-05', {});
    expect(h['2020-01-01']).toBeUndefined();
    expect(KEEP_DAYS).toBeGreaterThan(365);
  });
  it('룬 새긴 날·내 문장 날짜로 예전 기록을 되살림', () => {
    const h = mergedHistory({ '2026-12-03': { c: 0, r: 4, s: 0, m: 0 } }, [t('2026-12-03'), t('2026-12-04')], [t('2026-12-04'), t('2026-12-04')]);
    expect(h['2026-12-03']).toEqual({ c: 1, r: 4, s: 0, m: 0 });
    expect(h['2026-12-04']).toEqual({ c: 1, r: 0, s: 0, m: 2 });
    expect(amount(h['2026-12-04'])).toBe(3);
  });
  it('연속일: 오늘 안 했으면 어제부터 셈', () => {
    const one = { c: 1, r: 0, s: 0, m: 0 };
    const h = { '2026-12-01': one, '2026-12-03': one, '2026-12-04': one };
    expect(streaks(h, '2026-12-05')).toEqual({ active: 3, best: 2, cur: 2 });
    expect(streaks(h, '2026-12-06').cur).toBe(0);
  });
  it('기간별 합계와 막대', () => {
    const h = { '2026-12-05': { c: 1, r: 2, s: 1, m: 1 }, '2026-11-01': { c: 2, r: 0, s: 0, m: 0 } };
    expect(breakdown(h, 'week', '2026-12-05')).toEqual({ c: 1, r: 2, s: 1, m: 1 });
    expect(breakdown(h, 'year', '2026-12-05').c).toBe(3);
    expect(bars(h, 'week', '2026-12-05').total).toBe(4);
    expect(bars(h, 'all', '2026-12-05').total).toBe(6);
  });
});
