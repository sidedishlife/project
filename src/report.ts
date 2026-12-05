// 📊 학습 기록: 날짜별 기록(잔디) + 기간별 학습량 막대그래프
import type { Card } from './api';

/** 하루 기록: c 새 주문, r 복습(몬스터 처치), s 말하기 성공, l 반복 듣기 완주 */
export interface DayRec { c: number; r: number; s: number; l: number }
export type History = Record<string, DayRec>;
export type Period = 'week' | 'month' | 'year' | 'all';

const KST = 9 * 3600_000;
export const dayKey = (t: number) => new Date(t + KST).toISOString().slice(0, 10);
const keyToTime = (k: string) => Date.parse(`${k}T00:00:00+09:00`);
/** 그날 학습한 표현 수 = 새로 배운 주문 + 복습한 주문 */
export const amount = (d?: DayRec) => (d ? d.c + d.r : 0);
const empty = (): DayRec => ({ c: 0, r: 0, s: 0, l: 0 });

/** 저장된 기록 + 카드 만든 날짜로 되살린 기록 (기록 기능 이전 데이터 보완) */
export function mergedHistory(saved: History | undefined, cards: Card[]): History {
  const h: History = {};
  for (const [k, v] of Object.entries(saved ?? {})) h[k] = { ...empty(), ...v };
  const made: Record<string, number> = {};
  for (const c of cards) { const k = dayKey(c.created_at); made[k] = (made[k] ?? 0) + 1; }
  for (const [k, n] of Object.entries(made)) { h[k] = h[k] ?? empty(); h[k].c = Math.max(h[k].c, n); }
  return h;
}

/** 공부한 날 수, 지금 연속일, 최장 연속일 */
export function streaks(h: History, today: string) {
  const days = Object.keys(h).filter((k) => amount(h[k]) + h[k].s + h[k].l > 0).sort();
  let best = 0, run = 0, prev = 0;
  for (const k of days) {
    const t = keyToTime(k);
    run = prev && t - prev === 86400_000 ? run + 1 : 1;
    best = Math.max(best, run); prev = t;
  }
  // 지금 연속일: 오늘(아직 안 했으면 어제)부터 거꾸로 이어진 날 수
  const set = new Set(days);
  let t = keyToTime(today);
  if (!set.has(today)) t -= 86400_000;
  let cur = 0;
  while (set.has(dayKey(t)) && cur < 10000) { cur++; t -= 86400_000; }
  return { active: days.length, best, cur };
}

const level = (n: number) => (n <= 0 ? 0 : n < 5 ? 1 : n < 10 ? 2 : n < 20 ? 3 : 4);

/** 1년 잔디: 열 = 주(일~토), 칸 = 하루 */
export function heatmap(h: History, year: number, today: string, selected: string) {
  const jan1 = keyToTime(`${year}-01-01`);
  const start = jan1 - new Date(jan1 + KST).getUTCDay() * 86400_000; // 그 주 일요일부터
  const end = keyToTime(`${year}-12-31`);
  let cols = '', months = '', lastMonth = -1, col = 0;
  for (let w = start; w <= end; w += 7 * 86400_000, col++) {
    let cells = '';
    for (let d = 0; d < 7; d++) {
      const t = w + d * 86400_000, k = dayKey(t);
      const inYear = k.startsWith(`${year}-`);
      const future = k > today;
      const n = amount(h[k]);
      cells += inYear
        ? `<button class="hm l${future ? 'f' : level(n)} ${k === today ? 'today' : ''} ${k === selected ? 'sel' : ''}" data-day="${k}" ${future ? 'disabled' : ''} aria-label="${k} ${n}개" title="${Number(k.slice(5, 7))}월 ${Number(k.slice(8))}일 · ${n}개"></button>`
        : '<i class="hm out"></i>';
    }
    const m = new Date(Math.max(w, jan1) + KST).getUTCMonth();
    if (m !== lastMonth && Math.max(w, jan1) <= end) { months += `<span style="grid-column:${col + 1}">${m + 1}월</span>`; lastMonth = m; }
    cols += `<div class="hm-col">${cells}</div>`;
  }
  return `<p class="hm-help">칸 하나 = 하루 · 세로 한 줄 = 한 주(일~토) · 진할수록 많이 공부한 날 · 누르면 그날 기록</p><div class="hm-wrap"><div class="hm-days"><span></span><span>일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span>토</span></div>
    <div class="hm-scroll"><div class="hm-months" style="grid-template-columns:repeat(${col}, 16px)">${months}</div><div class="hm-grid">${cols}</div></div></div>`;
}

/** 기간별 막대 (주: 7일, 월: 최근 30일을 날짜별, 년: 12달, 전체: 달별) */
export function bars(h: History, period: Period, today: string) {
  const T = keyToTime(today);
  const items: { label: string; v: number; on?: boolean }[] = [];
  const W = ['일', '월', '화', '수', '목', '금', '토'];
  if (period === 'week' || period === 'month') {
    const n = period === 'week' ? 7 : 30;
    for (let i = n - 1; i >= 0; i--) {
      const t = T - i * 86400_000, k = dayKey(t);
      const label = period === 'week' ? (i === 0 ? '오늘' : W[new Date(t + KST).getUTCDay()]) : (i % 5 === 0 ? String(Number(k.slice(8))) : '');
      items.push({ label, v: amount(h[k]), on: i === 0 });
    }
  } else {
    const keys = Object.keys(h).sort();
    const cur = today.slice(0, 7);
    const first = period === 'year' ? `${today.slice(0, 4)}-01` : (keys[0] ?? today).slice(0, 7);
    const months: string[] = [];
    for (let [y, m] = first.split('-').map(Number); `${y}-${String(m).padStart(2, '0')}` <= (period === 'year' ? `${today.slice(0, 4)}-12` : cur); m === 12 ? (y++, m = 1) : m++) months.push(`${y}-${String(m).padStart(2, '0')}`);
    for (const mk of months.slice(-24)) {
      const v = Object.entries(h).filter(([k]) => k.startsWith(mk)).reduce((a, [, d]) => a + amount(d), 0);
      items.push({ label: `${Number(mk.slice(5))}월`, v, on: mk === cur });
    }
  }
  const max = Math.max(1, ...items.map((x) => x.v));
  const html = `<div class="bars ${period}">${items.map((x) => `<div class="bar ${x.on ? 'on' : ''}">
      <small>${x.v || (period === 'month' ? '' : 0)}</small><i style="height:${Math.max(x.v ? 6 : 3, Math.round((x.v / max) * 100))}%" class="${x.v ? '' : 'zero'}"></i><span>${x.label}</span></div>`).join('')}</div>`;
  // 요약 문장
  const days = period === 'week' ? 7 : period === 'month' ? 30 : 0;
  const total = items.reduce((a, x) => a + x.v, 0);
  const summary = days
    ? `최근 ${period === 'week' ? '한 주' : '30일'} 하루 평균 <b>${(total / days).toFixed(1)}개</b>의 표현을 학습했어요`
    : `${period === 'year' ? `${today.slice(0, 4)}년` : '지금까지'} 모두 <b>${total}개</b>의 표현을 학습했어요`;
  return { html, summary };
}

/** 선택한 기간의 종류별 합계 */
export function breakdown(h: History, period: Period, today: string) {
  const T = keyToTime(today);
  const from = period === 'week' ? dayKey(T - 6 * 86400_000) : period === 'month' ? dayKey(T - 29 * 86400_000) : period === 'year' ? `${today.slice(0, 4)}-01-01` : '0000';
  const s = empty();
  for (const [k, d] of Object.entries(h)) if (k >= from && k <= today) { s.c += d.c; s.r += d.r; s.s += d.s; s.l += d.l; }
  return s;
}
