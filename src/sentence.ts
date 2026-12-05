// 도감 카드용 문장 표시: 핵심 표현 강조, 강세(밑줄), 이어 읽기(‿)
import type { Card } from './api';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

// 기능어(보통 약하게 읽는 말): 나머지 단어(명사·동사·형용사·부사 등)에 강세 표시
const FUNCTION = new Set(('a an the and or but so if as of to in on at by for with from up into onto about over than then that this these those ' +
  "i me my you your he him his she her it its we us our they them their i'm i'll i've i'd you're you'll he's she's it's we're we'll they're " +
  'is am are was were be been being do does did have has had will would can could shall should may might must ' +
  "there here what who when where how let's let not no just very too also some any all each").split(/\s+/));
// 부정·의문사·축약 부정은 강세를 줌
const ALWAYS_STRESS = new Set(["don't", "can't", "won't", "didn't", "isn't", "aren't", "doesn't", "wasn't", "couldn't", "shouldn't", 'how', 'why', 'what', 'not', 'never']);

const core = (w: string) => w.toLowerCase().replace(/[’]/g, "'").replace(/^[^a-z']+|[^a-z']+$/g, '');
const stressed = (w: string) => { const c = core(w); return !!c && (ALWAYS_STRESS.has(c) || (!FUNCTION.has(c) && c.length > 1)); };
const endsConsonant = (w: string) => /[b-df-hj-np-tv-z]$/i.test(w) && !/[.,!?;:—–-]$/.test(w);
const startsVowel = (w: string) => /^[aeiou]/i.test(w) && !/^(u[ns]e|uni|one|eu)/i.test(w);

/** 발음 줄: 강세 단어 밑줄, 이어 읽는 곳 ‿ */
export function pronLine(en: string) {
  const ws = en.replace(/\s*([—–])\s*/g, '$1 ').split(/\s+/).filter(Boolean); // 대시 뒤 단어는 따로
  return ws.map((w, i) => {
    const body = stressed(w) ? `<u class="st">${esc(w)}</u>` : `<span class="wk">${esc(w)}</span>`;
    const next = ws[i + 1];
    const sep = next === undefined ? '' : endsConsonant(w) && startsVowel(next) ? '<i class="lk">‿</i>' : ' ';
    return body + sep;
  }).join('');
}

/** 핵심 표현 찾기: 주간 노트의 '핵심:' → 단어 목록의 숙어(두 단어 이상) 순서 */
export function keyPhrase(c: Pick<Card, 'en' | 'note' | 'words'>): string {
  const low = c.en.toLowerCase().replace(/[’]/g, "'");
  const cands: string[] = [];
  const m = /핵심:\s*([^\n]+?)(?:\.\s|$)/.exec(c.note ?? '');
  if (m) for (const part of m[1].split('/')) {
    const p = part.replace(/\(.*?\)/g, '').split('~')[0].replace(/\.\.\.|…/g, '').trim();
    if (p.split(/\s+/).length >= 2 || p.length >= 6) cands.push(p);
  }
  for (const w of c.words ?? []) if ((w.lemma || w.word).trim().includes(' ')) cands.push(w.lemma || w.word);
  for (const p of cands) {
    const k = p.toLowerCase().replace(/[’]/g, "'").replace(/[?.!,]+$/, '').trim();
    if (k && low.includes(k)) return c.en.substr(low.indexOf(k), k.length);
  }
  return '';
}

/** 영어 문장(단어 누르기 가능) + 핵심 표현 형광펜 */
export function sentenceHtml(en: string, key: string, tappable = true) {
  const tap = (s: string) => (tappable ? esc(s).replace(/[A-Za-z][A-Za-z'’-]*/g, (w) => `<span class="w" data-word="${w}">${w}</span>`) : esc(s));
  if (!key) return tap(en);
  const i = en.indexOf(key);
  return `${tap(en.slice(0, i))}<mark class="key">${tap(key)}</mark>${tap(en.slice(i + key.length))}`;
}
