// 교재: 기본 100개 패턴(8챕터) × 예문 3개 + 나의 실전 룬(9번째 지역, DAY 101~)
// 원본: pattern/data/patterns.json (기본), pattern/data/extra.json (Craft '영어 표현 노트' 폴더에서 매주 추가, 예전엔 구글 드라이브)
import raw from '../data/patterns.json';
import extraRaw from '../data/extra.json';

/** L·W = 기본 교재(생활·직장), D = 드라이브 문서 원문, AI = 예문이 모자라 보충 */
export type Scene = 'L' | 'W' | 'D' | 'AI';
export interface Example { en: string; ko: string; scene: Scene }
export interface Pattern { day: number; chapter: number; p: string; m: string; tip: string; form: string; use: string; note: string; pron?: string; extra: boolean; source?: string; added?: string; ex: Example[] }
export interface Chapter { no: number; title: string; days: number[]; extra?: boolean }

const toEx = (ex: string[][]) => ex.map(([en, ko, scene]) => ({ en, ko, scene: scene as Scene }));
export const PATTERNS: Pattern[] = [];
export const CHAPTERS: Chapter[] = [];
/** 예문 속에서 찾을 고정 부분이 패턴 표기와 다를 때 (예: "Let's touch base on ~" → "touch base on") */
const KEYS = new Map<string, string>();
for (const c of (raw as any).chapters) {
  CHAPTERS.push({ no: c.no, title: c.title, days: c.patterns.map((p: any) => p.day) });
  for (const p of c.patterns) {
    PATTERNS.push({ day: p.day, chapter: c.no, p: p.p, m: p.m, tip: p.tip, form: p.form, use: p.use, note: p.note, pron: p.pron, extra: false, ex: toEx(p.ex) });
  }
}
/** 기본 교재 개수(100). 진도·보스·하루 새 룬은 이 범위에서만 */
export const CORE = PATTERNS.length;
export const EXTRA_CHAPTER = 9;
const extras = ((extraRaw as any).patterns ?? []) as any[];
for (const p of extras) {
  if (p.key) KEYS.set(p.p, p.key);
  PATTERNS.push({ day: p.day, chapter: EXTRA_CHAPTER, p: p.p, m: p.m, tip: p.tip ?? '', form: p.form, use: p.use, note: p.note, pron: p.pron, extra: true, source: p.source, added: p.added, ex: toEx(p.ex) });
}
if (extras.length) CHAPTERS.push({ no: EXTRA_CHAPTER, title: '드라이브에서 매주 추가되는 실전 패턴', days: extras.map((p) => p.day), extra: true });
const BY_DAY = new Map(PATTERNS.map((p) => [p.day, p]));
export const byDay = (day: number) => BY_DAY.get(day)!;
export const chapterOf = (day: number) => byDay(day).chapter;
export const isExtra = (day: number) => day > CORE;
export const EXTRA_DAYS = extras.map((p) => p.day as number);
/** 화면에 보이는 번호: 기본 룬은 DAY 12, 실전 룬은 실전 3 (DAY 번호와 섞이지 않게) */
export const dayLabel = (day: number) => (isExtra(day) ? `실전 ${EXTRA_DAYS.indexOf(day) + 1}` : `DAY ${day}`);
export const hasDay = (day: number) => BY_DAY.has(day);
export const TOTAL = CORE;

/** 나의 문장: 바꿔 말하기로 만든 문장. 복습 문제에 교재 예문과 섞여 나옴 */
export interface Mine { id: number; day: number; en: string; ko: string; scene: 'work' | 'life'; created_at: number }
const MINE = new Map<number, Mine[]>();
export function setMine(list: Mine[]) {
  MINE.clear();
  for (const s of list) { const a = MINE.get(s.day) ?? []; a.push(s); MINE.set(s.day, a); }
}
export const mineOf = (day: number) => MINE.get(day) ?? [];
/** 교재 예문 3개 + 나의 문장 (문제 출제용) */
export const exList = (day: number): Example[] => [...byDay(day).ex, ...mineOf(day).map((s) => ({ en: s.en, ko: s.ko, scene: 'AI' as Scene }))];

/** 패턴의 고정 부분: "I'm planning to ~" → "I'm planning to", "I'll be -ing" → "I'll be", "What should I~?" → "What should I" */
export const stem = (p: string) => KEYS.get(p) ?? p.replace(/[~?]/g, ' ').replace(/-ing/g, ' ').replace(/\s+/g, ' ').trim();

const normTxt = (s: string) => s.toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
/** 문장 안에서 패턴의 고정 부분이 시작하는 위치 (대소문자 무시). 없으면 -1 */
export function stemAt(en: string, p: string) {
  return en.toLowerCase().replace(/[’]/g, "'").indexOf(stem(p).toLowerCase().replace(/[’]/g, "'"));
}
/** 답에 패턴이 들어 있는지 (구두점·대소문자 무시, 축약형 I'm = I am 허용) */
export function hasPattern(answer: string, p: string) {
  const expand = (s: string) => normTxt(s)
    .replace(/\bi'm\b/g, 'i am').replace(/\bi'll\b/g, 'i will').replace(/\bi'd\b/g, 'i would').replace(/\blet's\b/g, 'let us')
    .replace(/\bdon't\b/g, 'do not').replace(/\bwon't\b/g, 'will not').replace(/\baren't\b/g, 'are not').replace(/\bthat's\b/g, 'that is');
  return (' ' + expand(answer) + ' ').includes(' ' + expand(stem(p)) + ' ');
}
export const sameSentence = (a: string, b: string) => normTxt(a) === normTxt(b);

/** 영어 문장에서 패턴 부분을 <b>로 감싼 HTML (esc는 호출 쪽에서 넘김) */
export function markPattern(en: string, p: string, esc: (s: string) => string) {
  const i = stemAt(en, p);
  if (i < 0) return esc(en);
  const n = stem(p).length;
  return `${esc(en.slice(0, i))}<b class="pt">${esc(en.slice(i, i + n))}</b>${esc(en.slice(i + n))}`;
}

// ── 지역(챕터)과 그림
export interface Region { no: number; name: string; npc: string; npcName: string; bg: string; color: string; title: string }
export const REGIONS: Region[] = [
  { no: 1, name: '거울 호수 마을', npc: 'pe-npc-lake', npcName: '호수지기 엘라', bg: 'pe-bg-lake', color: '#f6b93b', title: '거울 호수의 룬술사' },
  { no: 2, name: '톱니 공방', npc: 'pe-npc-clock', npcName: '시계공 톡톡', bg: 'pe-bg-clock', color: '#b9a7da', title: '톱니 공방의 룬술사' },
  { no: 3, name: '별빛 천문대', npc: 'pe-npc-star', npcName: '천문학자 루미', bg: 'pe-bg-star', color: '#9cc0ff', title: '별빛의 예언자' },
  { no: 4, name: '대장간 골짜기', npc: 'pe-npc-smith', npcName: '대장장이 브리다', bg: 'pe-bg-forge', color: '#ff9a62', title: '룬을 벼리는 자' },
  { no: 5, name: '안개 숲', npc: 'pe-npc-forest', npcName: '숲의 정령 모아', bg: 'pe-bg-forest', color: '#7cc48f', title: '안개 숲의 길잡이' },
  { no: 6, name: '은빛 궁정', npc: 'pe-npc-butler', npcName: '궁정 집사 세바스', bg: 'pe-bg-court', color: '#cfd6e6', title: '은빛 궁정의 기사' },
  { no: 7, name: '수수께끼 사막', npc: 'pe-npc-sphinx', npcName: '스핑크스 냥크스', bg: 'pe-bg-desert', color: '#f6c94a', title: '수수께끼를 푼 자' },
  { no: 8, name: '구름다리 시장', npc: 'pe-npc-merchant', npcName: '떠돌이 상인 코코', bg: 'pe-bg-market', color: '#f2829f', title: '구름다리의 대화술사' },
  { no: 9, name: '나의 실전 룬', npc: 'pe-npc-guild', npcName: '길드장 마리', bg: 'pe-bg-guild', color: '#6fe0c6', title: '실전 룬술사' },
];
export const regionOf = (chapter: number) => REGIONS[chapter - 1];
