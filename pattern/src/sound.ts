// 강세·연음 표시 (규칙 기반)
// - 강세: 뜻을 실어 나르는 단어(명사·동사·형용사·부사·부정어)는 또렷하게, 기능어(I'm, the, to, about…)는 약하게
// - 연음: 앞 단어가 자음으로 끝나고 뒤 단어가 모음으로 시작하면 이어서 (worried‿about, pick‿up)
const FUNC = new Set(`a an the i i'm i'll i'd i've you you're you'll your yours he he's she she's it it's its we we're they they're me him her us them my his our their
this that these those am is are was were be been being do does did have has had will would can could shall should may might must
to of in on at for with from by about as into onto up out off over than then and or but so if when while because some any just
let's let me what's who's there's that's what who where when how why which s`.split(/\s+/));
const VOWEL = /^[aeiou]/i;
export interface Tok { w: string; stress: boolean; link: boolean }
const bare = (w: string) => w.toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9']/g, '');
function endsConsonant(w: string) {
  if (/[.,!?;:]$/.test(w)) return false; // 쉼표·마침표에서는 끊어 읽음
  const b = bare(w).replace(/'/g, '');
  if (!b || /\d$/.test(b)) return false;
  const last = b[b.length - 1];
  if (last === 'e') return b.length > 2 && !/[aeiou]/.test(b[b.length - 2]); // make·like → 자음 소리, see·free → 모음
  if (last === 'w' || last === 'h' && /[aeiou]h$/.test(b)) return false; // now·how·oh
  return !/[aeiou]/.test(last);
}
export function sound(en: string): Tok[] {
  const ws = en.split(/\s+/).filter(Boolean);
  return ws.map((w, i) => {
    const b = bare(w);
    const next = ws[i + 1];
    return { w, stress: !!b && !FUNC.has(b) && !/^\d+$/.test(b) ? true : /n't$/.test(b), link: !!next && endsConsonant(w) && VOWEL.test(next.replace(/^[^a-z]+/i, '')) && !/^(hour|honest|honor)/i.test(next) };
  });
}
/** 화면용 HTML: 강세 단어는 <span class="st">, 연음은 ‿ */
export function soundHtml(en: string, esc: (s: string) => string) {
  return sound(en).map((t, i, a) => `${t.stress ? `<span class="st">${esc(t.w)}</span>` : esc(t.w)}${i < a.length - 1 ? (t.link ? '<span class="lk">‿</span>' : ' ') : ''}`).join('');
}
