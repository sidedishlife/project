// 게임 규칙: 등급별 문제 종류, 정답 판정, 오늘 배울 수 있는지, 보스 출현, 퀘스트
import { PATTERNS, CHAPTERS, CORE, EXTRA_DAYS, byDay, chapterOf, exList, mineOf, stem, stemAt, hasPattern, sameSentence, type Pattern } from './content';

export interface Rune { day: number; stage: number; due: number; reviews: number; lapses: number; learned_at: number }
export type Grade = 'again' | 'hard' | 'good';
export type Rand = () => number;

// ── 등급 (기억 단계 0~7)
export interface Tier { key: string; name: string; color: string; stars: number }
const TIERS: Tier[] = [
  { key: 'sprout', name: '새싹', color: '#8bd16f', stars: 1 },
  { key: 'bronze', name: '브론즈', color: '#d98a52', stars: 2 },
  { key: 'silver', name: '실버', color: '#cfd6e6', stars: 3 },
  { key: 'gold', name: '골드', color: '#f6c94a', stars: 4 },
  { key: 'diamond', name: '다이아', color: '#73d6f2', stars: 5 },
  { key: 'master', name: '마스터', color: '#c98cf5', stars: 6 },
];
/** 0 새싹, 1 브론즈, 2~3 실버, 4~5 골드, 6 다이아, 7 마스터 */
export function tierOf(stage: number): Tier {
  return TIERS[stage >= 7 ? 5 : stage >= 6 ? 4 : stage >= 4 ? 3 : stage >= 2 ? 2 : stage >= 1 ? 1 : 0];
}
export const ALL_TIERS = TIERS;
/** 잊음이 그림: 등급이 오를수록 강한 몬스터 */
export const monsterOf = (stage: number) => (stage >= 4 ? 'pe-mon-3' : stage >= 2 ? 'pe-mon-2' : 'pe-mon-1');
export const monsterName = (stage: number) => (stage >= 4 ? '왕관 잊음이' : stage >= 2 ? '도둑 잊음이' : '꼬마 잊음이');

// ── 헷갈리는 짝 (같은 상황에서 둘 중 무엇을 쓰나)
export const PAIRS: [number, number][] = [
  [86, 98], [95, 96], [29, 28], [34, 35], [60, 65], [13, 25], [76, 77], [79, 80], [48, 49], [54, 55], [1, 2], [83, 71],
];
export const pairOf = (day: number) => { const p = PAIRS.find(([a, b]) => a === day || b === day); return p ? (p[0] === day ? p[1] : p[0]) : 0; };

// ── 문제
export type Question =
  | { kind: 'listen'; day: number; ex: number; en: string; choices: string[]; answer: number }
  | { kind: 'blank'; day: number; ex: number; en: string; ko: string; before: string; after: string; choices: string[]; answer: number }
  | { kind: 'order'; day: number; ex: number; en: string; ko: string; tiles: string[] }
  | { kind: 'speak'; day: number; ex: number; en: string; ko: string }
  | { kind: 'apply'; day: number }
  | { kind: 'pair'; day: number; ex: number; en: string; ko: string; before: string; after: string; choices: string[]; answer: number }
  /** 각인 1단계: 패턴을 보기 전에 먼저 말해 보기 */
  | { kind: 'challenge'; day: number; en: string; ko: string }
  /** 각인 3단계: 내 상황으로 바꿔 말하기 (직장 = AI가 상황 제시, 생활 = 자유) */
  | { kind: 'swap'; day: number; scene: 'work' | 'life' }
  /** 보스 이야기 미션 한 줄 */
  | { kind: 'story'; day: number; en: string; ko: string; line: number };

export const QUESTION_LABEL: Record<Question['kind'], string> = {
  listen: '듣고 뜻 고르기', blank: '빈칸 채우기', order: '단어 순서 맞추기', speak: '말해서 공격', apply: '응용 주문', pair: '헷갈리는 짝 대결',
  challenge: '도전 · 먼저 말해 보기', swap: '내 상황', story: '마지막 일격 · 이야기 미션',
};

function shuffle<T>(a: T[], r: Rand): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
/** 같은 챕터를 먼저, 모자라면 다른 챕터에서 다른 패턴 n개 */
function others(day: number, n: number, r: Rand, ok: (q: Pattern) => boolean = () => true): Pattern[] {
  const me = byDay(day);
  const near = shuffle(PATTERNS.filter((q) => q.day !== day && q.chapter === me.chapter && ok(q)), r);
  const far = shuffle(PATTERNS.filter((q) => q.day !== day && q.chapter !== me.chapter && ok(q)), r);
  return [...near, ...far].slice(0, n);
}
function withAnswer(right: string, wrong: string[], r: Rand) {
  const choices = shuffle([right, ...wrong], r);
  return { choices, answer: choices.indexOf(right) };
}
function split(en: string, p: string) {
  const i = stemAt(en, p), n = stem(p).length;
  return i < 0 ? null : { before: en.slice(0, i), after: en.slice(i + n) };
}

export function makeListen(day: number, ex: number, r: Rand): Question {
  const p = byDay(day), e = exList(day)[ex];
  const wrong = others(day, 3, r).map((q) => q.ex[Math.floor(r() * 3)].ko);
  return { kind: 'listen', day, ex, en: e.en, ...withAnswer(e.ko, wrong, r) };
}
export function makeBlank(day: number, ex: number, r: Rand): Question {
  const p = byDay(day), e = exList(day)[ex], s = split(e.en, p.p);
  if (!s) return makeOrder(day, ex, r);
  const mine = stem(p.p).toLowerCase();
  const pool = [pairOf(day) ? byDay(pairOf(day)) : null, ...others(day, 6, r)].filter(Boolean) as Pattern[];
  const wrong = [...new Set(pool.map((q) => stem(q.p)).filter((t) => t.toLowerCase() !== mine))].slice(0, 3);
  return { kind: 'blank', day, ex, en: e.en, ko: e.ko, ...s, ...withAnswer(stem(p.p), wrong, r) };
}
export function makeOrder(day: number, ex: number, r: Rand): Question {
  const e = exList(day)[ex];
  const words = e.en.split(/\s+/).filter(Boolean);
  let tiles = shuffle(words, r);
  for (let k = 0; k < 5 && tiles.join(' ') === words.join(' ') && words.length > 1; k++) tiles = shuffle(words, r);
  return { kind: 'order', day, ex, en: e.en, ko: e.ko, tiles };
}
export function makePair(day: number, ex: number, r: Rand): Question | null {
  const other = pairOf(day);
  if (!other) return null;
  const p = byDay(day), e = exList(day)[ex], s = split(e.en, p.p);
  if (!s) return null;
  return { kind: 'pair', day, ex, en: e.en, ko: e.ko, ...s, ...withAnswer(stem(p.p), [stem(byDay(other).p)], r) };
}

/** 복습 문제: 등급이 오를수록 어려운 종류. 예문은 복습할 때마다 돌아가며 */
export function reviewQuestion(rune: Rune, r: Rand): Question {
  // 나의 문장이 있으면 복습 두 번에 한 번은 내 문장으로
  const day = rune.day, mine = mineOf(day).length;
  const ex = mine && rune.reviews % 2 === 1 ? 3 + (Math.floor(rune.reviews / 2) % mine) : rune.reviews % 3;
  if (rune.stage <= 0) return makeListen(day, ex, r);
  if (rune.stage === 1) return rune.reviews % 2 ? makeOrder(day, ex, r) : makeBlank(day, ex, r);
  if (rune.stage <= 3) return { kind: 'speak', day, ex, en: exList(day)[ex].en, ko: exList(day)[ex].ko };
  if (rune.stage === 6) return (rune.reviews % 2 === 0 && makePair(day, ex, r)) || { kind: 'apply', day };
  return { kind: 'apply', day };
}
/** 새 룬 각인 직후 시험 3문제 (예문 3개를 하나씩) */
export const learnQuiz = (day: number, r: Rand): Question[] => [makeListen(day, 0, r), makeBlank(day, 1, r), makeOrder(day, 2, r)];
/** 보스전: 챕터 패턴을 섞은 10문제 (AI·녹음 없이 빠르게) */
export function bossQuiz(chapter: number, r: Rand, n = 10): Question[] {
  const days = shuffle(CHAPTERS[chapter - 1].days, r);
  const out: Question[] = [];
  for (let i = 0; out.length < n; i++) {
    const day = days[i % days.length], ex = Math.floor(r() * 3);
    const kind = i % 4;
    out.push(kind === 0 ? makeListen(day, ex, r) : kind === 1 ? makeBlank(day, ex, r) : kind === 2 ? makeOrder(day, ex, r) : (makePair(day, ex, r) ?? makeBlank(day, ex, r)));
  }
  return out;
}
/** 보스전 = 객관식 5문제 + 이야기 미션 3줄. 8개 중 6개 이상이면 승리 */
export const BOSS_MC = 5;
export const STORY_LINES = 3;
export const BOSS_PASS = 6;
/** 이야기 미션에 쓸 패턴 3개 (챕터에서 무작위, DAY 순서대로) */
export const storyDays = (chapter: number, r: Rand) => shuffle(CHAPTERS[chapter - 1].days, r).slice(0, STORY_LINES).sort((a, b) => a - b);
/** AI가 이야기를 못 만들 때: 각 패턴의 예문으로 대신 */
export const storyFallback = (days: number[], r: Rand) => days.map((d) => { const e = byDay(d).ex[Math.floor(r() * 3)]; return { ko: e.ko, en: e.en }; });
/** 바꿔 말하기: 예문에서 바꿀 부분(패턴 고정 부분 밖, 끝 문장부호 제외) */
export function slotOf(en: string, p: string): { before: string; pat: string; slot: string; after: string } {
  const i = stemAt(en, p), n = stem(p).length;
  if (i < 0) return { before: '', pat: '', slot: en, after: '' };
  const head = en.slice(0, i), pat = en.slice(i, i + n), tail = en.slice(i + n);
  const m = tail.match(/^(\s*)(.*?)([.?!]*)$/s)!;
  if (m[2].trim()) return { before: head, pat, slot: m[1] + m[2], after: m[3] };
  return { before: '', pat: '', slot: head, after: pat + tail };
}

// ── 판정
export const orderCorrect = (q: Extract<Question, { kind: 'order' }>, picked: string[]) => sameSentence(picked.join(' '), q.en);
/** 말하기·타자 점수 → 채점 (점수는 speak.ts의 compare 결과) */
export const speakGrade = (score: number): Grade => (score >= 85 ? 'good' : score >= 60 ? 'hard' : 'again');
/** 응용 주문 채점: 패턴은 코드가 먼저 확인, 문법·뜻은 AI */
export function applyGrade(answer: string, day: number, ai: { grammar_ok: boolean; meaning_ok: boolean }): { grade: Grade; patternOk: boolean } {
  const patternOk = hasPattern(answer, byDay(day).p);
  if (patternOk && ai.grammar_ok && ai.meaning_ok) return { grade: 'good', patternOk };
  if (patternOk && ai.meaning_ok) return { grade: 'hard', patternOk };
  return { grade: 'again', patternOk };
}

// ── 진도
export interface Progress { runes: Map<number, Rune>; bossCleared: number[]; learnedToday: number; perDay: number }
export const REVIEW_CAP = 30;
export const dueRunes = (runes: Iterable<Rune>, now: number) => [...runes].filter((r) => r.due <= now).sort((a, b) => a.due - b.due);
/** 오늘 싸울 잊음이 (하루 최대 30마리) */
export const battleQueue = (runes: Iterable<Rune>, now: number) => dueRunes(runes, now).slice(0, REVIEW_CAP);
/** 다음에 배울 기본 패턴 (실전 룬은 따로) */
export const nextDay = (runes: Map<number, Rune>) => { for (let d = 1; d <= CORE; d++) if (!runes.has(d)) return d; return 0; };
/** 아직 새기지 않은 실전 룬 (하루 개수 제한 없이 원할 때) */
export const extraWaiting = (runes: Map<number, Rune>) => EXTRA_DAYS.filter((d) => !runes.has(d));

/** 보스가 나온 챕터: 모든 패턴을 배웠고 모두 브론즈 이상, 아직 안 깸 */
export function bossReady(pr: Pick<Progress, 'runes' | 'bossCleared'>): number {
  for (const c of CHAPTERS) {
    if (c.extra || pr.bossCleared.includes(c.no)) continue; // 실전 룬 지역은 보스 없음
    if (c.days.every((d) => (pr.runes.get(d)?.stage ?? -1) >= 1)) return c.no;
  }
  return 0;
}

export type LearnLock = { ok: true; day: number } | { ok: false; why: 'done' | 'battle' | 'today' | 'boss'; day: number; chapter?: number };
/** 새 룬을 배울 수 있는지: 전투 먼저 → 오늘 정한 개수 → 이전 챕터 보스 */
export function learnLock(pr: Progress, now: number): LearnLock {
  const day = nextDay(pr.runes);
  if (!day) return { ok: false, why: 'done', day: 0 };
  if (dueRunes(pr.runes.values(), now).length) return { ok: false, why: 'battle', day };
  // 보스를 먼저 봄: 보스를 깨기 전엔 내일이 와도 다음 지역을 못 배우므로 '내일 만나요'라고 하면 안 됨
  const ch = chapterOf(day);
  if (ch > 1 && !pr.bossCleared.includes(ch - 1)) return { ok: false, why: 'boss', day, chapter: ch - 1 };
  if (pr.learnedToday >= pr.perDay) return { ok: false, why: 'today', day };
  return { ok: true, day };
}
/** 지금 머무는 지역: 다음 패턴의 지역. 단, 앞 지역 보스를 아직 못 깼으면 앞 지역에 머묾 */
export function currentChapter(pr: Pick<Progress, 'runes' | 'bossCleared'>): number {
  const day = nextDay(pr.runes);
  if (!day) return CHAPTERS.length;
  const ch = chapterOf(day);
  return ch > 1 && !pr.bossCleared.includes(ch - 1) ? ch - 1 : ch;
}
/** 지금 챕터에 처음 들어가는 참인지 (실력 테스트 제안용) */
export function chapterStart(runes: Map<number, Rune>): number {
  const day = nextDay(runes);
  if (!day) return 0;
  const c = CHAPTERS[chapterOf(day) - 1];
  return c.days.every((d) => !runes.has(d)) ? c.no : 0;
}

// ── 오늘의 퀘스트·경험치
export const XP = { learn: 20, good: 10, hard: 5, again: 2, combo: 2, speak: 5, apply: 15, boss: 100, streakPerDay: 5, streakMax: 50 };
/** learned = 기본 패턴(하루 개수 제한 대상), extra = 실전 룬 */
export interface Today { date: string; reviewed: number; learned: number; extra?: number; spoken: number; applied: number; claimed: string[] }
export const emptyToday = (date: string): Today => ({ date, reviewed: 0, learned: 0, spoken: 0, applied: 0, claimed: [] });
export interface Quest { id: string; label: string; goal: number; xp: number; progress: (t: Today, dueLeft: number) => number }
export const QUESTS: Quest[] = [
  { id: 'battle', label: '잊음이 모두 물리치기', goal: 1, xp: 30, progress: (t, dueLeft) => (t.reviewed > 0 && dueLeft === 0 ? 1 : 0) },
  { id: 'learn', label: '새 룬 1개 각인', goal: 1, xp: 20, progress: (t) => Math.min(1, t.learned + (t.extra ?? 0)) },
  { id: 'speak', label: '말해서 공격 3번 성공', goal: 3, xp: 20, progress: (t) => Math.min(3, t.spoken) },
  { id: 'apply', label: '응용 주문 1번 성공', goal: 1, xp: 20, progress: (t) => Math.min(1, t.applied) },
];
