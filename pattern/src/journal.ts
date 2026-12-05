// 모험 일지: 날짜별 기록(잔디) + 연속 공부 + 기간별 학습량 (1탄 report.ts를 2탄 기록에 맞춰 옮김)

/** 하루 기록: c 새로 새긴 룬, r 복습(잊음이 처치), s 말하기 성공, m 내 문장 만듦 */
export interface DayRec { c: number; r: number; s: number; m: number }
export type History = Record<string, DayRec>;
export type Period = 'week' | 'month' | 'year' | 'all';

const KST = 9 * 3600_000;
const DAY = 86400_000;
export const dayKey = (t: number) => new Date(t + KST).toISOString().slice(0, 10);
const keyToTime = (k: string) => Date.parse(`${k}T00:00:00+09:00`);
/** 그날 학습량 = 새 룬 + 복습 + 내 문장 (말하기는 복습 안에 포함되므로 따로 더하지 않음) */
export const amount = (d?: DayRec) => (d ? d.c + d.r + d.m : 0);
const empty = (): DayRec => ({ c: 0, r: 0, s: 0, m: 0 });
/** 저장할 때 남기는 기간 (상태 저장 용량 제한 때문) */
export const KEEP_DAYS = 800;

/** 오늘 기록을 저장된 일지에 반영하고, 오래된 날은 잘라 냄 */
export function recordDay(h: History | undefined, date: string, rec: Partial<DayRec>): History {
  const out: History = { ...(h ?? {}) };
  const cur = { ...empty(), ...out[date] };
  for (const k of ['c', 'r', 's', 'm'] as const) if (rec[k] !== undefined) cur[k] = Math.max(cur[k], rec[k]!);
  out[date] = cur;
  const cut = dayKey(keyToTime(date) - KEEP_DAYS * DAY);
  for (const k of Object.keys(out)) if (k < cut) delete out[k];
  return out;
}

/** 저장된 일지 + 룬 새긴 날짜 + 내 문장 만든 날짜로 되살린 기록 (일지 기능 이전 공부도 잔디에 나오게) */
export function mergedHistory(saved: History | undefined, learnedAt: number[], sentencesAt: number[]): History {
  const h: History = {};
  for (const [k, v] of Object.entries(saved ?? {})) h[k] = { ...empty(), ...v };
  const bump = (list: number[], f: 'c' | 'm') => {
    const n: Record<string, number> = {};
    for (const t of list) { const k = dayKey(t); n[k] = (n[k] ?? 0) + 1; }
    for (const [k, v] of Object.entries(n)) { h[k] = h[k] ?? empty(); h[k][f] = Math.max(h[k][f], v); }
  };
  bump(learnedAt, 'c');
  bump(sentencesAt, 'm');
  return h;
}

const active = (d?: DayRec) => !!d && amount(d) + d.s > 0;

/** 공부한 날 수, 지금 연속일, 최장 연속일 */
export function streaks(h: History, today: string) {
  const days = Object.keys(h).filter((k) => active(h[k])).sort();
  let best = 0, run = 0, prev = 0;
  for (const k of days) {
    const t = keyToTime(k);
    run = prev && t - prev === DAY ? run + 1 : 1;
    best = Math.max(best, run); prev = t;
  }
  // 지금 연속일: 오늘(아직 안 했으면 어제)부터 거꾸로 이어진 날 수
  const set = new Set(days);
  let t = keyToTime(today);
  if (!set.has(today)) t -= DAY;
  let cur = 0;
  while (set.has(dayKey(t)) && cur < 10000) { cur++; t -= DAY; }
  return { active: days.length, best, cur };
}

export const heatLevel = (n: number) => (n <= 0 ? 0 : n < 3 ? 1 : n < 6 ? 2 : n < 10 ? 3 : 4);

/** 1년 잔디: 열 = 주(일~토), 칸 = 하루 */
export function heatmap(h: History, year: number, today: string, selected: string) {
  const jan1 = keyToTime(`${year}-01-01`);
  const start = jan1 - new Date(jan1 + KST).getUTCDay() * DAY; // 그 주 일요일부터
  const end = keyToTime(`${year}-12-31`);
  let cols = '', months = '', lastMonth = -1, col = 0;
  for (let w = start; w <= end; w += 7 * DAY, col++) {
    let cells = '';
    for (let d = 0; d < 7; d++) {
      const k = dayKey(w + d * DAY);
      const inYear = k.startsWith(`${year}-`);
      const future = k > today;
      const n = amount(h[k]);
      cells += inYear
        ? `<button class="hm l${future ? 'f' : heatLevel(n)} ${k === today ? 'today' : ''} ${k === selected ? 'sel' : ''}" data-act="jday" data-k="${k}" ${future ? 'disabled' : ''} aria-label="${Number(k.slice(5, 7))}월 ${Number(k.slice(8))}일 ${n}개"></button>`
        : '<i class="hm out"></i>';
    }
    const m = new Date(Math.max(w, jan1) + KST).getUTCMonth();
    if (m !== lastMonth && Math.max(w, jan1) <= end) { months += `<span style="grid-column:${col + 1}">${m + 1}월</span>`; lastMonth = m; }
    cols += `<div class="hm-col">${cells}</div>`;
  }
  return `<div class="hm-wrap"><div class="hm-days"><span></span><span>일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span>토</span></div>
    <div class="hm-scroll"><div class="hm-months" style="grid-template-columns:repeat(${col}, 16px)">${months}</div><div class="hm-grid">${cols}</div></div></div>`;
}

/** 기간별 막대 (주: 7일, 월: 최근 30일, 년: 12달, 전체: 달별 최근 24달) */
export function bars(h: History, period: Period, today: string) {
  const T = keyToTime(today);
  const items: { label: string; v: number; on?: boolean }[] = [];
  const W = ['일', '월', '화', '수', '목', '금', '토'];
  if (period === 'week' || period === 'month') {
    const n = period === 'week' ? 7 : 30;
    for (let i = n - 1; i >= 0; i--) {
      const t = T - i * DAY, k = dayKey(t);
      const label = period === 'week' ? (i === 0 ? '오늘' : W[new Date(t + KST).getUTCDay()]) : (i % 5 === 0 ? String(Number(k.slice(8))) : '');
      items.push({ label, v: amount(h[k]), on: i === 0 });
    }
  } else {
    const keys = Object.keys(h).sort();
    const cur = today.slice(0, 7);
    const first = period === 'year' ? `${today.slice(0, 4)}-01` : (keys[0] ?? today).slice(0, 7);
    const last = period === 'year' ? `${today.slice(0, 4)}-12` : cur;
    const months: string[] = [];
    let [y, m] = first.split('-').map(Number);
    while (`${y}-${String(m).padStart(2, '0')}` <= last) { months.push(`${y}-${String(m).padStart(2, '0')}`); if (m === 12) { y++; m = 1; } else m++; }
    for (const mk of months.slice(-24)) {
      const v = Object.entries(h).filter(([k]) => k.startsWith(mk)).reduce((a, [, d]) => a + amount(d), 0);
      items.push({ label: `${Number(mk.slice(5))}월`, v, on: mk === cur });
    }
  }
  const max = Math.max(1, ...items.map((x) => x.v));
  const html = `<div class="bars ${period}">${items.map((x) => `<div class="jbar ${x.on ? 'on' : ''}">
      <small>${x.v || (period === 'month' ? '' : 0)}</small><i style="height:${Math.max(x.v ? 6 : 3, Math.round((x.v / max) * 100))}%" class="${x.v ? '' : 'zero'}"></i><span>${x.label}</span></div>`).join('')}</div>`;
  const days = period === 'week' ? 7 : period === 'month' ? 30 : 0;
  const total = items.reduce((a, x) => a + x.v, 0);
  const summary = days
    ? `최근 ${period === 'week' ? '한 주' : '30일'} 하루 평균 <b>${(total / days).toFixed(1)}개</b>를 공부했어요`
    : `${period === 'year' ? `${today.slice(0, 4)}년` : '지금까지'} 모두 <b>${total}개</b>를 공부했어요`;
  return { html, summary, total };
}

/** 선택한 기간의 종류별 합계 */
export function breakdown(h: History, period: Period, today: string) {
  const T = keyToTime(today);
  const from = period === 'week' ? dayKey(T - 6 * DAY) : period === 'month' ? dayKey(T - 29 * DAY) : period === 'year' ? `${today.slice(0, 4)}-01-01` : '0000';
  const s = empty();
  for (const [k, d] of Object.entries(h)) if (k >= from && k <= today) { s.c += d.c; s.r += d.r; s.s += d.s; s.m += d.m; }
  return s;
}
