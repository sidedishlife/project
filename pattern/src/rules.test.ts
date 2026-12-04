import { describe, it, expect } from 'vitest';
import { PATTERNS, CHAPTERS, stem, stemAt, hasPattern, byDay, setMine } from './content';
import { sound } from './sound';
import { currentChapter, reviewQuestion, makeBlank, makeListen, makeOrder, makePair, learnQuiz, bossQuiz, orderCorrect, applyGrade, speakGrade, learnLock, bossReady, battleQueue, nextDay, pairOf, PAIRS, slotOf, storyDays, storyFallback, BOSS_PASS, BOSS_MC, STORY_LINES, type Rune } from './rules';
import { patternSchedule, INTERVALS } from '../../supabase/functions/api/srs';

const seeded = (s = 1) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const rune = (day: number, stage: number, extra: Partial<Rune> = {}): Rune => ({ day, stage, due: 0, reviews: 0, lapses: 0, learned_at: 0, ...extra });

describe('교재', () => {
  it('100개 패턴, 예문 300개, DAY 순서대로', () => {
    const core = PATTERNS.filter((p) => !p.extra);
    expect(core.length).toBe(100);
    expect(core.map((p) => p.day)).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
    expect(PATTERNS.every((p) => p.ex.length === 3)).toBe(true);
    expect(CHAPTERS.slice(0, 8).map((c) => c.days.length)).toEqual([18, 9, 6, 20, 6, 6, 17, 18]);
  });
  it('모든 예문에 패턴의 고정 부분이 그대로 들어 있음 (빈칸·형광펜이 깨지지 않게)', () => {
    const miss = PATTERNS.flatMap((p) => p.ex.filter((e) => stemAt(e.en, p.p) < 0).map((e) => `${p.day} ${e.en}`));
    expect(miss).toEqual([]);
  });
  it('패턴 고정 부분 뽑기', () => {
    expect(stem("I'm planning to ~")).toBe("I'm planning to");
    expect(stem("I'll be -ing")).toBe("I'll be");
    expect(stem('What should I~?')).toBe('What should I');
    expect(stem("Aren't you ~?")).toBe("Aren't you");
  });
  it('답에 패턴이 있는지: 대소문자·축약형 무시', () => {
    expect(hasPattern("i am worried about tomorrow's test", "I'm worried about ~")).toBe(true);
    expect(hasPattern('I worry about the test', "I'm worried about ~")).toBe(false);
    expect(hasPattern('Do you want to go?', 'Do you want ~?')).toBe(true);
  });
  it('헷갈리는 짝은 서로를 가리킴', () => {
    for (const [a, b] of PAIRS) { expect(pairOf(a)).toBe(b); expect(pairOf(b)).toBe(a); }
  });
});

describe('나의 실전 룬 (드라이브)', () => {
  const ex = PATTERNS.filter((p) => p.extra);
  it('DAY 101부터 빈틈없이, 9번째 지역, 예문 3개와 설명 칸이 다 있음', () => {
    expect(ex.map((p) => p.day)).toEqual(Array.from({ length: ex.length }, (_, i) => 101 + i));
    expect(ex.every((p) => p.chapter === 9 && p.ex.length === 3 && p.form && p.use && p.note && p.m)).toBe(true);
    expect(CHAPTERS.find((c) => c.no === 9)?.days).toEqual(ex.map((p) => p.day));
  });
  it('실전 룬은 기본 진도·보스에 끼지 않음', () => {
    const all = Array.from({ length: 100 }, (_, i) => rune(i + 1, 1, { due: 9e12 }));
    expect(nextDay(new Map(all.map((r) => [r.day, r])))).toBe(0);
  });
});

describe('각인 4단계', () => {
  it('강세·연음: 내용어는 강세, 기능어는 약하게, 자음+모음은 이어서', () => {
    const t = sound("I'm worried about my mom's health.");
    expect(t.filter((x) => x.stress).map((x) => x.w)).toEqual(['worried', "mom's", 'health.']);
    expect(t[1].link).toBe(true); // worried‿about
    expect(sound("I don't feel like going out.").find((x) => x.w === "don't")?.stress).toBe(true);
    expect(sound('Hi, I am here.')[0].link).toBe(false); // 쉼표에서 끊음
  });
  it('기본 100개 모두 발음 줄이 있음', () => {
    expect(PATTERNS.filter((p) => !p.extra && !p.pron)).toEqual([]);
  });
  it('바꿔 말하기 칸: 패턴 뒤 부분, 문장부호 제외', () => {
    expect(slotOf("I'm worried about the deadline.", "I'm worried about ~")).toEqual({ before: '', pat: "I'm worried about", slot: ' the deadline', after: '.' });
    const s = slotOf('This phrasing sounds a bit awkward, so let\'s fix it.', '~ sounds a bit awkward');
    expect(s.pat).toBe('sounds a bit awkward');
    for (const p of PATTERNS) for (const e of p.ex) { const x = slotOf(e.en, p.p); expect(x.before + x.pat + x.slot + x.after).toBe(e.en); }
  });
  it('나의 문장이 있으면 복습 두 번에 한 번은 내 문장', () => {
    setMine([{ id: 1, day: 12, en: "I'm worried about my son's cold.", ko: '아들 감기가 걱정돼', scene: 'life', created_at: 0 }]);
    const q = reviewQuestion(rune(12, 2, { reviews: 1 }), seeded()) as any;
    expect(q.en).toBe("I'm worried about my son's cold.");
    expect((reviewQuestion(rune(12, 2, { reviews: 2 }), seeded()) as any).en).toBe(byDay(12).ex[2].en);
    setMine([]);
  });
  it('보스: 객관식 5 + 이야기 3줄, 6개 이상 승리', () => {
    expect([BOSS_MC, STORY_LINES, BOSS_PASS]).toEqual([5, 3, 6]);
    const d = storyDays(1, seeded());
    expect(d.length).toBe(3);
    expect(d.every((x) => CHAPTERS[0].days.includes(x))).toBe(true);
    expect(storyFallback(d, seeded()).every((l) => l.en && l.ko)).toBe(true);
  });
});

describe('문제 만들기', () => {
  it('듣기: 보기 4개, 정답은 그 예문의 해석', () => {
    const q = makeListen(12, 0, seeded()) as any;
    expect(q.choices.length).toBe(4);
    expect(q.choices[q.answer]).toBe(byDay(12).ex[0].ko);
    expect(new Set(q.choices).size).toBe(4);
  });
  it('빈칸: 앞+정답+뒤 = 원문, 보기 중복 없음', () => {
    for (const p of PATTERNS) for (const ex of [0, 1, 2]) {
      const q = makeBlank(p.day, ex, seeded(p.day + ex)) as any;
      if (q.kind !== 'blank') continue;
      expect(q.before + q.choices[q.answer] + q.after).toBe(p.ex[ex].en);
      expect(new Set(q.choices.map((c: string) => c.toLowerCase())).size).toBe(q.choices.length);
      expect(q.choices.length).toBeGreaterThanOrEqual(2);
    }
  });
  it('순서 맞추기: 섞인 조각으로 원문을 만들 수 있고, 판정은 구두점 무시', () => {
    const q = makeOrder(1, 0, seeded()) as any;
    expect([...q.tiles].sort()).toEqual(byDay(1).ex[0].en.split(' ').sort());
    expect(orderCorrect(q, byDay(1).ex[0].en.split(' '))).toBe(true);
    expect(orderCorrect(q, [...q.tiles].reverse())).toBe(byDay(1).ex[0].en.split(' ').reverse().join(' ') === byDay(1).ex[0].en);
  });
  it('짝 대결: 짝이 있는 패턴만, 보기 2개', () => {
    const q = makePair(86, 0, seeded()) as any;
    expect(q.choices.length).toBe(2);
    expect(q.choices[q.answer]).toBe('What about');
    expect(makePair(3, 0, seeded())).toBeNull();
  });
  it('등급별 문제 종류', () => {
    const r = seeded();
    expect(reviewQuestion(rune(5, 0), r).kind).toBe('listen');
    expect(['blank', 'order']).toContain(reviewQuestion(rune(5, 1), r).kind);
    expect(reviewQuestion(rune(5, 2), r).kind).toBe('speak');
    expect(reviewQuestion(rune(5, 3), r).kind).toBe('speak');
    expect(reviewQuestion(rune(5, 4), r).kind).toBe('apply');
    expect(reviewQuestion(rune(86, 6), r).kind).toBe('pair');
    expect(reviewQuestion(rune(5, 6), r).kind).toBe('apply');
    expect(reviewQuestion(rune(5, 7), r).kind).toBe('apply');
  });
  it('복습마다 예문이 돌아감', () => {
    const r = seeded();
    const ens = [0, 1, 2].map((n) => (reviewQuestion(rune(20, 2, { reviews: n }), r) as any).en);
    expect(new Set(ens).size).toBe(3);
  });
  it('각인 시험 3문제, 보스전 10문제', () => {
    expect(learnQuiz(7, seeded()).map((q) => q.kind)).toEqual(['listen', 'blank', 'order']);
    const b = bossQuiz(1, seeded());
    expect(b.length).toBe(10);
    expect(b.every((q) => CHAPTERS[0].days.includes(q.day))).toBe(true);
  });
});

describe('채점', () => {
  it('말하기 점수 → 채점', () => {
    expect([speakGrade(100), speakGrade(85), speakGrade(70), speakGrade(40)]).toEqual(['good', 'good', 'hard', 'again']);
  });
  it('응용: 패턴 없이 맞는 문장은 틀림, 문법만 틀리면 아슬아슬', () => {
    expect(applyGrade("I'm worried about my exam.", 12, { grammar_ok: true, meaning_ok: true }).grade).toBe('good');
    expect(applyGrade("I'm worried about my exam.", 12, { grammar_ok: false, meaning_ok: true }).grade).toBe('hard');
    expect(applyGrade('I worry my exam.', 12, { grammar_ok: true, meaning_ok: true }).grade).toBe('again');
  });
  it('틀리면 2단계만 하락 (서버와 같은 규칙)', () => {
    const r = patternSchedule({ stage: 5, reviews: 3, lapses: 0 }, 'again', 0);
    expect([r.stage, r.due]).toEqual([3, INTERVALS[0]]);
  });
});

describe('진도', () => {
  const pr = (runes: Rune[], extra = {}) => ({ runes: new Map(runes.map((r) => [r.day, r])), bossCleared: [] as number[], learnedToday: 0, perDay: 1, ...extra });
  it('처음엔 DAY 1을 배울 수 있음', () => {
    expect(learnLock(pr([]), 1000)).toEqual({ ok: true, day: 1 });
  });
  it('전투가 남아 있으면 먼저 싸워야 함', () => {
    expect(learnLock(pr([rune(1, 0, { due: 500 })]), 1000)).toMatchObject({ ok: false, why: 'battle' });
  });
  it('오늘 정한 개수를 배웠으면 내일', () => {
    expect(learnLock(pr([rune(1, 0, { due: 5000 })], { learnedToday: 1 }), 1000)).toMatchObject({ ok: false, why: 'today', day: 2 });
  });
  it('챕터 1을 다 배워도 보스를 깨야 챕터 2', () => {
    const all = CHAPTERS[0].days.map((d) => rune(d, 1, { due: 9e12 }));
    expect(learnLock(pr(all), 1000)).toMatchObject({ ok: false, why: 'boss', chapter: 1, day: 19 });
    expect(bossReady(pr(all))).toBe(1);
    expect(learnLock(pr(all, { bossCleared: [1] }), 1000)).toEqual({ ok: true, day: 19 });
  });
  it('보스를 못 깼으면 오늘 몫을 다 했어도 보스 안내가 먼저, 지역도 그대로', () => {
    const all = CHAPTERS[0].days.map((d) => rune(d, 1, { due: 9e12 }));
    expect(learnLock(pr(all, { learnedToday: 1 }), 1000)).toMatchObject({ ok: false, why: 'boss' });
    expect(currentChapter(pr(all))).toBe(1);
    expect(currentChapter(pr(all, { bossCleared: [1] }))).toBe(2);
  });
  it('보스는 모든 룬이 브론즈 이상일 때만', () => {
    const all = CHAPTERS[0].days.map((d, i) => rune(d, i === 0 ? 0 : 1));
    expect(bossReady(pr(all))).toBe(0);
  });
  it('하루 전투는 최대 30마리, 오래된 것부터', () => {
    const many = Array.from({ length: 40 }, (_, i) => rune(i + 1, 1, { due: 100 - i }));
    const q = battleQueue(many, 1000);
    expect(q.length).toBe(30);
    expect(q[0].day).toBe(40);
  });
  it('다음에 배울 DAY는 빈 곳 중 가장 앞', () => {
    expect(nextDay(new Map([[1, rune(1, 0)], [3, rune(3, 0)]]))).toBe(2);
  });
});
