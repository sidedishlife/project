// 교재: 100개 패턴(8챕터) × 예문 3개. 원본은 pattern/data/patterns.json
import raw from '../data/patterns.json';

export type Scene = 'L' | 'W';
export interface Example { en: string; ko: string; scene: Scene }
export interface Pattern { day: number; chapter: number; p: string; m: string; tip: string; form: string; use: string; note: string; ex: Example[] }
export interface Chapter { no: number; title: string; days: number[] }

export const PATTERNS: Pattern[] = [];
export const CHAPTERS: Chapter[] = [];
for (const c of (raw as any).chapters) {
  CHAPTERS.push({ no: c.no, title: c.title, days: c.patterns.map((p: any) => p.day) });
  for (const p of c.patterns) {
    PATTERNS.push({ day: p.day, chapter: c.no, p: p.p, m: p.m, tip: p.tip, form: p.form, use: p.use, note: p.note, ex: p.ex.map(([en, ko, scene]: string[]) => ({ en, ko, scene: scene as Scene })) });
  }
}
export const byDay = (day: number) => PATTERNS[day - 1];
export const chapterOf = (day: number) => byDay(day).chapter;
export const TOTAL = PATTERNS.length;

/** 패턴의 고정 부분: "I'm planning to ~" → "I'm planning to", "I'll be -ing" → "I'll be", "What should I~?" → "What should I" */
export const stem = (p: string) => p.replace(/[~?]/g, ' ').replace(/-ing/g, ' ').replace(/\s+/g, ' ').trim();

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
];
export const regionOf = (chapter: number) => REGIONS[chapter - 1];
