// 패턴 영어: 100개 패턴을 룬으로 모으고, 잊음이(망각)와 싸우며 장기 기억으로 만드는 게임
// 화면: 마을 / 배우기(룬 각인) / 전투(복습) / 도감, 그 밖에 룬 상세·보스전·실력 테스트·설정
import './style.css';
import { api, hasToken, setToken, ApiError } from '../../src/api';
import { unlockAudio, playTimes, stopAudio, prefetchVoice, getRate, setRate } from '../../src/audio';
import { recordingSupported, startRecording, stopAndTranscribe, cancelRecording } from '../../src/recorder';
import { compare, hintOf, type SpeakResult } from '../../src/speak';
import { levelOf } from '../../src/game';
import { CHAPTERS, byDay, chapterOf, regionOf, markPattern, REGIONS, TOTAL, isExtra, EXTRA_CHAPTER, EXTRA_DAYS, dayLabel, hasDay, hasPattern, setMine, mineOf, type Mine } from './content';
import { soundHtml } from './sound';
import { recordDay, mergedHistory, streaks, heatmap, bars, breakdown, amount, type History, type Period } from './journal';
import {
  tierOf, ALL_TIERS, monsterOf, monsterName, reviewQuestion, bossQuiz, makeOrder, orderCorrect, speakGrade, applyGrade,
  battleQueue, dueRunes, learnLock, bossReady, chapterStart, currentChapter, nextDay, extraWaiting, QUESTS, XP, emptyToday, QUESTION_LABEL, BOSS_PASS,
  BOSS_MC, STORY_LINES, storyDays, storyFallback, slotOf,
  type Rune, type Question, type Grade, type Today,
} from './rules';
import { papi, setOnLoggedOut, type Task, type Check } from './papi';
import { pushInfo, pushOn, pushOff, type PushInfo } from './ppush';

const app = document.getElementById('app')!;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const art = (name: string) => `./art/${name}.webp`;
const rnd = Math.random;
const now = () => Date.now();
const kstDay = (t = now()) => new Date(t + 9 * 3600_000).toISOString().slice(0, 10);

// ───────── 아이콘 (같은 굵기의 선 아이콘)
const ICONS: Record<string, string> = {
  castle: 'M4 21V10l2-2 2 2v3h2V7l2-3 2 3v6h2v-3l2-2 2 2v11zM10 21v-4a2 2 0 0 1 4 0v4',
  rune: 'M12 2l8 5v10l-8 5-8-5V7zM12 7v10M8.5 9.5l7 5M15.5 9.5l-7 5',
  sword: 'M14.5 4H20v5.5L10 19.5 6.5 16zM5 15l4 4M3 21l3-3',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h7',
  flame: 'M12 22a7 7 0 0 0 7-7c0-4-3-6-4-9-1 2-2 3-3 3 0-3-1-5-3-7 0 4-4 6-4 13a7 7 0 0 0 7 7z',
  mic: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4',
  play: 'M7 4l13 8-13 8z',
  stop: 'M6 6h12v12H6z',
  back: 'M15 5l-7 7 7 7',
  keyboard: 'M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  scroll: 'M6 3h11a3 3 0 0 1 0 6H6M6 3a3 3 0 0 0 0 6v9a3 3 0 0 0 3 3h9a3 3 0 0 0 3-3v-1H9v1a3 3 0 0 1-3 3',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .3-1.5-1.5L17 5l-3-1-1 2h-2L10 4 7 5l.5 2L6 8.5 4 8l-1 3 2 1v1l-2 1 1 3 2-.5L7.5 17 7 19l3 1 1-2h2l1 2 3-1-.5-2 1.5-1.5 2 .5 1-3-2-1z',
  check: 'M4 12l5 5L20 6',
  lock: 'M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z',
  crown: 'M3 8l4 4 5-7 5 7 4-4-2 11H5z',
  turtle: 'M3 15c0-4 4-7 8-7s8 3 8 7zM19 13h2M6 15l-1 3M16 15l1 3',
  journal: 'M4 5h16v16H4zM4 9h16M8 3v4M16 3v4M8 13h2M14 13h2M8 17h2M14 17h2',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
};
const ico = (n: string) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;
const gem = (color: string) => `<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M18 8h24l12 14-24 32L6 22z" fill="${color}" stroke="#3a2540" stroke-width="4" stroke-linejoin="round"/><path d="M6 22h48M18 8l12 46 12-46" fill="none" stroke="#3a2540" stroke-width="2.5" opacity=".5"/><path d="M14 20l6-8" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>`;
const starsOf = (stage: number) => { const n = tierOf(stage).stars; return `<span class="stars">${'★'.repeat(n)}</span><span class="stars dim">${'★'.repeat(6 - n)}</span>`; };

// ───────── 상태
interface PState {
  today: Today; bossCleared: number[]; perDay: number; listenRounds: number; recentTasks: Record<string, string[]>; bestCombo: number; applied: number; seenIntro?: boolean;
  // 2탄 전용 레벨·연속일 (1탄 기록과 따로)
  xp: number; streak: number; lastDay: string | null;
  notify: { on: boolean; hour: number }; // 복습 알림 (한국 시각, 매시 정각)
  history?: History; // 모험 일지 (날짜별 새 룬·복습·말하기)
}
let me: { name: string } | null = null;
let runes = new Map<number, Rune>();
let st: PState = { today: emptyToday(kstDay()), bossCleared: [], perDay: 1, listenRounds: 20, recentTasks: {}, bestCombo: 0, applied: 0, xp: 0, streak: 0, lastDay: null, notify: { on: false, hour: 21 } };

type Screen = 'loading' | 'login' | 'home' | 'learn' | 'battle' | 'dex' | 'rune' | 'boss' | 'skip' | 'settings' | 'journal' | 'cards';
let screen: Screen = 'loading';
let busy = '';
let modal = '';
let dexChapter = 0;
let dexMine = false;
let learnMode: 'day' | 'real' = 'day'; // 배우기 탭: DAY 학습 / 실전 룬
const coreCount = () => [...runes.keys()].filter((d) => !isExtra(d)).length; // 도감 '내 문장' 탭
let mine: Mine[] = []; // 나의 문장 (최신이 앞)
const setMineList = (list: Mine[]) => { mine = list; setMine(list); };
let runeDay = 0;
// 영어 가리기: 한글을 보고 먼저 떠올린 뒤 눌러서 확인 (1탄 도감 방식)
const shownEn = new Set<string>();
let showAllEn = (() => { try { return localStorage.getItem('pe-show-en') === '1'; } catch { return false; } })();
const isShown = (k: string) => showAllEn || shownEn.has(k);
/** 가려진 영어: 누르면 보임, 보인 영어를 다시 누르면 가림 */
const hideEn = (k: string, html: string) => isShown(k)
  ? `<div class="en-shown" data-act="hideen" data-k="${k}">${html}</div>`
  : `<button class="en-hidden" data-act="showen" data-k="${k}">${ico('eye')}눌러서 영어 보기</button>`;
const enToggle = () => `<button class="chip toggle-en" data-act="allen">${ico('eye')}${showAllEn ? '영어 가리기' : '영어 모두 보기'}</button>`;
// 일지 화면
let jYear = 0, jDay = '', jPeriod: Period = 'week';

const today = (): Today => (st.today.date === kstDay() ? st.today : (st.today = emptyToday(kstDay())));
const level = () => levelOf(st.xp);
let pinfo: PushInfo | null = null;
const hourLabel = (h: number) => `${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}시`;
const progress = () => ({ runes, bossCleared: st.bossCleared, learnedToday: today().learned, perDay: st.perDay });
const dueLeft = () => dueRunes(runes.values(), now()).length;
const titleOf = () => (st.bossCleared.length ? regionOf(Math.max(...st.bossCleared)).title : '견습 룬술사');
const curChapter = () => currentChapter({ runes, bossCleared: st.bossCleared });

function toast(msg: string, ms = 3200) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

// ───────── 저장
let saveTimer = 0;
function saveState() {
  clearTimeout(saveTimer);
  const d = today();
  st.history = recordDay(st.history, d.date, { c: d.learned + (d.extra ?? 0), r: d.reviewed, s: d.spoken });
  saveTimer = window.setTimeout(() => { papi.saveState(st).catch(() => {}); }, 600);
}
/** 경험치 주기 (2탄 전용 레벨). 하루 첫 공부면 연속 공부 보너스 */
function gain(xp: number) {
  const before = level().lv;
  const t = kstDay(), y = kstDay(now() - 86400_000);
  if (st.lastDay !== t) {
    st.streak = st.lastDay === y ? st.streak + 1 : 1;
    st.lastDay = t;
    xp += Math.min(st.streak * XP.streakPerDay, XP.streakMax);
  }
  st.xp += xp;
  claimQuests();
  saveState();
  if (level().lv > before) modal = 'levelup';
}
function claimQuests() {
  const d = today();
  for (const q of QUESTS) {
    if (d.claimed.includes(q.id) || q.progress(d, dueLeft()) < q.goal) continue;
    d.claimed.push(q.id);
    st.xp += q.xp;
    toast(`퀘스트 완료! ${q.label} +${q.xp} XP`);
  }
  saveState();
}

// ───────── 문제 풀이 (배우기·전투·보스·실력 테스트 공용)
interface Run {
  q: Question;
  done: boolean; grade: Grade | null;
  chosen: number; picked: number[]; typed: string; typing: boolean;
  recording: boolean; spoken: SpeakResult | null; tries: number; hint: boolean;
  task: Task | null; check: (Check & { patternOk: boolean }) | null; loading: string;
  playing: boolean;
  free: boolean; saved: boolean; // 바꿔 말하기: 자유 문장인지, 나의 문장집에 저장했는지
}
const newRun = (q: Question): Run => ({ q, done: false, grade: null, chosen: -1, picked: [], typed: '', typing: false, recording: false, spoken: null, tries: 0, hint: false, task: null, check: null, loading: '', playing: false, free: q.kind === 'swap' && q.scene === 'life', saved: false });
let onFinish: (r: Run) => void = () => {};

async function say(text: string, times = 1, r?: Run) {
  unlockAudio();
  if (r) { r.playing = true; render(); }
  try { await playTimes(text, times); } catch (e) { if (!/Abort/.test(errMsg(e))) toast(errMsg(e)); } finally { if (r) { r.playing = false; render(); } }
}
function finish(r: Run, grade: Grade) {
  r.done = true; r.grade = grade;
  stopAudio();
  onFinish(r);
  render();
  setTimeout(() => { const t = document.querySelector('.sheet > .btn:last-of-type') ?? document.querySelector('.result'); t?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 90);
}
async function loadTask(r: Run) {
  const p = byDay(r.q.day);
  r.loading = '잊음이가 문제를 내는 중…'; render();
  try {
    const avoid = st.recentTasks[p.day] ?? [];
    r.task = await papi.task({ pattern: p.p, meaning: p.m, tip: p.tip, examples: p.ex.map((e) => e.en), avoid, scene: r.q.kind === 'swap' ? r.q.scene : undefined });
    st.recentTasks[p.day] = [r.task.ko, ...avoid].slice(0, 4);
    saveState();
  } catch (e) {
    // 바꿔 말하기(직장)는 AI가 안 되면 자유롭게 말하기로
    if (r.q.kind === 'swap') { r.free = true; toast(`${errMsg(e)} · 자유롭게 말하기로 바꿨어요`); return; }
    // AI가 안 될 때는 예문 말하기로 대신
    const ex = p.ex[Math.floor(rnd() * 3)];
    r.q = { kind: 'speak', day: p.day, ex: p.ex.indexOf(ex), en: ex.en, ko: ex.ko };
    toast(`${errMsg(e)} · 예문 말하기로 바꿨어요`);
  } finally { r.loading = ''; render(); }
}
async function judgeSpoken(r: Run, text: string, spoken: boolean) {
  const q = r.q;
  if (q.kind === 'speak') {
    r.spoken = compare(q.en, text);
    r.tries++;
    const g = speakGrade(r.spoken.score);
    if (g === 'good' || r.tries >= 2) {
      if (spoken && g !== 'again') { today().spoken++; }
      finish(r, r.hint && g === 'good' ? 'hard' : g);
    } else render();
    return;
  }
  if (q.kind === 'challenge' || q.kind === 'story' || q.kind === 'swap') {
    const p = byDay(q.day);
    r.loading = '채점 중…'; r.typed = text; render();
    try {
      const c = q.kind === 'swap'
        ? await papi.check({ pattern: p.p, meaning: p.m, answer: text, spoken, ...(r.free || !r.task ? { free: true } : { ko: r.task.ko, sample_en: r.task.sample_en }) })
        : await papi.check({ pattern: p.p, meaning: p.m, ko: q.ko, sample_en: q.en, answer: text, spoken });
      const { grade, patternOk } = applyGrade(text, q.day, c);
      r.check = { ...c, patternOk };
      if (spoken && grade !== 'again') today().spoken++;
      if (q.kind === 'swap' && grade !== 'again') saveMine(r, q.scene);
      finish(r, grade);
    } catch (e) {
      // 도전은 AI가 안 돼도 정답만 보여 주고 넘어감
      if (q.kind === 'challenge') finish(r, 'again'); else toast(errMsg(e));
    } finally { r.loading = ''; render(); }
    return;
  }
  if (q.kind === 'apply' && r.task) {
    const p = byDay(q.day);
    r.loading = '채점 중…'; render();
    try {
      const c = await papi.check({ pattern: p.p, meaning: p.m, ko: r.task.ko, sample_en: r.task.sample_en, answer: text, spoken });
      const { grade, patternOk } = applyGrade(text, q.day, c);
      r.check = { ...c, patternOk };
      r.typed = text;
      if (grade === 'good') { today().applied++; st.applied++; }
      if (spoken && grade !== 'again') today().spoken++;
      finish(r, grade);
    } catch (e) { toast(errMsg(e)); } finally { r.loading = ''; render(); }
  }
}
/** 바꿔 말하기로 만든 문장(고친 문장)을 나의 문장집에 저장. 패턴이 그대로 들어간 문장만 */
async function saveMine(r: Run, scene: 'work' | 'life') {
  const c = r.check;
  if (!c || r.saved) return;
  const en = hasPattern(c.corrected, byDay(r.q.day).p) ? c.corrected : r.typed;
  if (!hasPattern(en, byDay(r.q.day).p)) return;
  r.saved = true;
  today().applied++; st.applied++;
  try {
    const s = await papi.addSentence({ day: r.q.day, en, ko: c.ko || (r.task?.ko ?? ''), scene });
    setMineList([s, ...mine]);
  } catch (e) { r.saved = false; toast(errMsg(e)); }
  render();
}
async function toggleMic(r: Run) {
  unlockAudio();
  if (!recordingSupported()) { r.typing = true; toast('이 브라우저는 녹음을 못 해요. 타자로 입력해 주세요'); render(); return; }
  if (!r.recording) {
    try { stopAudio(); await startRecording(20_000, () => toggleMic(r)); r.recording = true; render(); } catch (e) { toast(errMsg(e)); r.typing = true; render(); }
    return;
  }
  r.recording = false; r.loading = '알아듣는 중…'; render();
  try {
    const text = await stopAndTranscribe('en');
    r.loading = '';
    await judgeSpoken(r, text, true);
  } catch (e) { r.loading = ''; toast(errMsg(e)); render(); }
}

function heardHtml(s: SpeakResult) {
  return s.marks.map((m) => (m.ok ? esc(m.w) : `<span class="x">${esc(m.w)}</span>`)).join(' ');
}
function resultBox(r: Run) {
  if (!r.done || !r.grade) return '';
  const q = r.q;
  const word = q.kind === 'swap' ? (r.grade === 'good' ? '내 문장 완성!' : r.grade === 'hard' ? '거의 다 왔어요' : '패턴을 넣어 다시 해 봐요')
    : q.kind === 'story' ? (r.grade === 'good' ? '명중!' : r.grade === 'hard' ? '스쳤어요!' : '빗나갔어요')
    : r.grade === 'good' ? '정답! 잊음이를 물리쳤어요' : r.grade === 'hard' ? '아슬아슬! 조금만 더' : '아쉬워요, 룬을 빼앗겼어요';
  if (q.kind === 'challenge') {
    // 도전: 내 말(취소선)과 정답을 나란히. 맞혔으면 칭찬
    const p = byDay(q.day), hit = r.grade === 'good';
    return `<div class="result ${hit ? 'good' : 'hard'}"><div class="big">${hit ? '봉인 해제! 이미 알고 있었네요' : '봉인 해제! 차이를 보세요'}</div>
      <div class="diff">${r.typed && r.typed !== '(모름)' && !hit ? `<div class="me">${esc(r.typed)}</div>` : ''}
      <div class="ok">${markPattern(q.en, p.p, esc)}</div>
      <div class="small">${esc(r.check?.comment_ko || p.tip)}</div></div></div>
      <div class="btn-row"><button class="btn sm plain" data-act="replay">${ico('play')}들어 보기</button></div>`;
  }
  let body = '';
  if ('en' in q && q.kind !== 'listen') body = `<div class="fix">${markPattern(q.en, byDay(q.day).p, esc)}</div>`;
  if (q.kind === 'listen') body = `<div class="fix">${esc(q.en)}</div><div class="small">${esc(q.choices[q.answer])}</div>`;
  if ((q.kind === 'apply' || q.kind === 'swap' || q.kind === 'story') && r.check) {
    body = `<div class="judge"><span class="${r.check.patternOk ? '' : 'no'}">패턴 ${r.check.patternOk ? '✓' : '✗'}</span><span class="${r.check.grammar_ok ? '' : 'no'}">문법 ${r.check.grammar_ok ? '✓' : '✗'}</span><span class="${r.check.meaning_ok ? '' : 'no'}">뜻 ${r.check.meaning_ok ? '✓' : '✗'}</span></div>
      <div class="small" style="margin-top:6px">내 답: ${esc(r.typed)}</div>
      <div class="fix">${markPattern(r.check.corrected, byDay(q.day).p, esc)}</div>
      <div class="small">${esc(r.check.comment_ko)}</div>
      ${q.kind === 'swap' && r.saved ? `<div class="small saved">${ico('check')}나의 문장집에 저장했어요</div>` : ''}`;
  }
  const playText = q.kind === 'apply' || q.kind === 'swap' ? (r.check?.corrected ?? '') : 'en' in q ? (r.check?.corrected && q.kind === 'story' ? r.check.corrected : q.en) : '';
  return `<div class="result ${r.grade}"><div class="big">${word}</div>${body}</div>
    <div class="btn-row">${playText ? `<button class="btn sm plain" data-act="replay">${ico('play')}다시 듣기</button>` : ''}
    ${(q.kind === 'apply' || q.kind === 'story') && r.grade !== 'good' ? `<button class="btn sm lav" data-act="objection">제 답도 맞아요</button>` : ''}
    ${q.kind === 'swap' && r.grade !== 'good' ? `<button class="btn sm lav" data-act="retry">다시 말하기</button>` : ''}</div>`;
}

/** 문제 카드 (배우기 시험·전투·보스·실력 테스트 공용) */
function questionCard(r: Run, label?: string) {
  const q = r.q, p = byDay(q.day);
  const ty = `<span class="ty">${esc(label ?? QUESTION_LABEL[q.kind])}</span>`;
  if (r.loading) return `<div class="qcard">${ty}<div class="spin"></div><div class="muted" style="text-align:center">${esc(r.loading)}</div></div>`;
  if (q.kind === 'listen') {
    return `<div class="qcard">${ty}
      <button class="btn mint" data-act="replay" style="align-self:center">${ico('play')}${r.playing ? '듣는 중…' : '다시 듣기'}</button>
      <div class="choices">${q.choices.map((c, i) => `<button class="choice ${r.done && i === q.answer ? 'right' : r.done && i === r.chosen ? 'wrong' : ''}" data-act="choose" data-i="${i}" ${r.done ? 'disabled' : ''}>${esc(c)}</button>`).join('')}</div>
      ${resultBox(r)}</div>`;
  }
  if (q.kind === 'blank' || q.kind === 'pair') {
    const fill = r.done ? `<span class="blank">${esc(q.choices[q.answer])}</span>` : '<span class="blank">&nbsp;</span>';
    return `<div class="qcard">${ty}
      <div class="ko">${esc(q.ko)}</div>
      <div class="en">${esc(q.before)}${fill}${esc(q.after)}</div>
      <div class="choices">${q.choices.map((c, i) => `<button class="choice en ${r.done && i === q.answer ? 'right' : r.done && i === r.chosen ? 'wrong' : ''}" data-act="choose" data-i="${i}" ${r.done ? 'disabled' : ''}>${esc(c)}</button>`).join('')}</div>
      ${resultBox(r)}</div>`;
  }
  if (q.kind === 'order') {
    const built = r.picked.map((i) => `<button class="tile" data-act="unpick" data-i="${i}" ${r.done ? 'disabled' : ''}>${esc(q.tiles[i])}</button>`).join('');
    return `<div class="qcard">${ty}
      <div class="ko">${esc(q.ko)}</div>
      <div class="built">${built}</div>
      ${r.done ? '' : `<div class="tiles">${q.tiles.map((t, i) => `<button class="tile ${r.picked.includes(i) ? 'used' : ''}" data-act="pick" data-i="${i}">${esc(t)}</button>`).join('')}</div>
      <button class="btn" data-act="submitOrder" ${r.picked.length === q.tiles.length ? '' : 'disabled'}>${ico('bolt')}주문 완성</button>`}
      ${resultBox(r)}</div>`;
  }
  // 말하기 / 응용 / 도전 / 바꿔 말하기 / 이야기
  const isApply = q.kind === 'apply';
  const ko = isApply || q.kind === 'swap' ? (r.free ? '' : r.task?.ko ?? '') : q.ko;
  const hint = q.kind === 'speak' && r.hint ? `<div class="en muted">${esc(hintOf(q.en))}</div>` : '';
  const tried = r.spoken && !r.done ? `<div class="heard">${heardHtml(r.spoken)}</div><div class="muted small" style="text-align:center">${r.spoken.score}점 · 들린 말: ${esc(r.spoken.heard)}<br>한 번 더 말해 보세요</div>` : '';
  const submit = q.kind === 'challenge' ? '이렇게 말할래요' : q.kind === 'swap' ? '내 문장 완성' : '룬 발사';
  const input = r.typing
    ? `<input class="answer" id="ans" autocomplete="off" autocapitalize="sentences" spellcheck="false" placeholder="${q.kind === 'challenge' ? '아는 단어로 일단 써 보세요' : '영어로 입력'}" value="${esc(r.typed === '(모름)' ? '' : r.typed)}">
       <button class="btn" data-act="submitTyped">${ico('bolt')}${submit}</button>`
    : `<button class="mic ${r.recording ? 'rec' : ''}" data-act="mic" aria-label="${r.recording ? '말하기 끝' : '말하기 시작'}">${ico(r.recording ? 'stop' : 'mic')}</button>
       <div class="muted small" style="text-align:center">${r.recording ? '다 말했으면 한 번 더 누르세요' : '누르고 영어로 말하세요'}</div>`;
  const giveup = q.kind === 'challenge' ? '모르겠어요, 보여 주세요' : isApply || q.kind === 'story' ? '모르겠어요' : '';
  const lead = q.kind === 'challenge'
    ? `<div class="ko">"${esc(ko)}"</div><div class="small muted" style="text-align:center">아직 패턴을 몰라도 괜찮아요. 아는 단어로 일단 말해 보세요.<br>내 말과 정답의 차이를 보는 순간 기억이 붙어요.</div>`
    : q.kind === 'swap' && r.free
      ? `<div class="rn">${esc(p.p)}</div><div class="ko" style="font-size:18px">${q.scene === 'work' ? '요즘 회사 일로' : '요즘 내 생활로'} 하나 말해 보세요</div>
         <div class="small muted" style="text-align:center">${q.scene === 'work' ? '예: 도면 검토, 공정 회의, 협력사 회신, 보고서…' : '예: 가족, 건강, 운동, 주말 계획, 집안일…'}</div>`
      : `<div class="rn">${esc(p.p)}</div><div class="ko">"${esc(ko)}"</div>`;
  return `<div class="qcard">${ty}
    ${lead}
    ${hint}
    ${r.done ? '' : `${tried}${input}
      <div class="btn-row">
        <button class="btn sm plain" data-act="typing">${ico(r.typing ? 'mic' : 'keyboard')}${r.typing ? '말로 하기' : '타자로'}</button>
        ${q.kind === 'speak' && !r.hint ? `<button class="btn sm plain" data-act="hint">${ico('bulb')}힌트</button>` : ''}
        ${giveup ? `<button class="btn sm plain" data-act="giveup">${giveup}</button>` : ''}
      </div>`}
    ${resultBox(r)}</div>`;
}

/** 문제 카드 안의 버튼 처리 */
function handleQuestion(r: Run, act: string, el: HTMLElement): boolean {
  const q = r.q;
  const i = Number(el.dataset.i);
  switch (act) {
    case 'replay': {
      const t = q.kind === 'apply' || q.kind === 'swap' ? r.check?.corrected ?? '' : 'en' in q ? (q.kind === 'story' && r.check?.corrected) || q.en : '';
      if (t) say(t, 1, r);
      return true;
    }
    case 'choose':
      if (r.done || (q.kind !== 'listen' && q.kind !== 'blank' && q.kind !== 'pair')) return true;
      r.chosen = i;
      finish(r, i === q.answer ? 'good' : 'again');
      if ('en' in q) say(q.en);
      return true;
    case 'pick': if (!r.picked.includes(i)) r.picked.push(i); render(); return true;
    case 'unpick': r.picked = r.picked.filter((x) => x !== i); render(); return true;
    case 'submitOrder':
      if (q.kind === 'order') { finish(r, orderCorrect(q, r.picked.map((k) => q.tiles[k])) ? 'good' : 'again'); say(q.en); }
      return true;
    case 'mic': toggleMic(r); return true;
    case 'typing': r.typing = !r.typing; if (r.recording) { cancelRecording(); r.recording = false; } render(); setTimeout(() => (document.getElementById('ans') as HTMLInputElement | null)?.focus(), 50); return true;
    case 'hint': r.hint = true; render(); return true;
    case 'submitTyped': {
      const v = (document.getElementById('ans') as HTMLInputElement | null)?.value.trim() ?? '';
      if (!v) { toast('영어로 입력해 주세요'); return true; }
      r.typed = v;
      judgeSpoken(r, v, false);
      return true;
    }
    case 'retry':
      if (q.kind === 'swap') { Object.assign(r, { done: false, grade: null, check: null, spoken: null, tries: 0, saved: r.saved }); render(); }
      return true;
    case 'giveup':
      if (q.kind === 'challenge') { r.typed = '(모름)'; finish(r, 'again'); return true; }
      if (q.kind === 'story') { r.typed = '(모름)'; r.check = { grammar_ok: false, meaning_ok: false, corrected: q.en, comment_ko: '이렇게 말하면 돼요.', patternOk: false }; finish(r, 'again'); return true; }
      if (q.kind === 'apply' && r.task) { r.check = { grammar_ok: false, meaning_ok: false, corrected: r.task.sample_en, comment_ko: '이렇게 말하면 돼요. 다음엔 꼭 맞혀 봐요!', patternOk: false }; r.typed = '(모름)'; finish(r, 'again'); }
      return true;
    case 'objection':
      // AI 채점이 틀렸다고 느낄 때: 바로 정답 처리
      if (r.grade !== 'good') { r.grade = 'good'; if (q.kind === 'apply') { today().applied++; st.applied++; } onFinish(r); toast('정답으로 바꿨어요'); render(); }
      return true;
  }
  return false;
}

// ───────── 화면 틀: 위쪽 그림 영역 + 아래 불투명 학습 영역
/** art: 그림 이름, top: 그림 위 내용, sheet: 아래 내용, floater: 두 영역 경계에 걸치는 카드 */
function layout(bg: string, top: string, sheet: string, floater = '') {
  return `<header class="art ${floater ? 'float' : ''}" style="background-image:url(${art(bg)})">${top}${floater ? `<div class="floater">${floater}</div>` : ''}</header>
    <section class="sheet ${floater ? 'under-float' : ''}">${sheet}</section>`;
}
const backBtn = (act = 'home', label = '마을로', extra = '') => `<button class="iconbtn" data-act="${act}" ${extra} aria-label="${label}">${ico('back')}</button>`;
const tabletHtml = (p: ReturnType<typeof byDay>, label: string, _tip = false) =>
  `<div class="tablet"><div class="d">${esc(label)}</div><div class="p">${esc(p.p)}</div><div class="m">${esc(p.m)}</div></div>`;
/** 패턴 설명: 구조 · 언제 쓰나 · 주의·비교 */
const howCard = (p: ReturnType<typeof byDay>) => `<div class="card how">
    <div class="form">${esc(p.form)}</div>
    <div class="hrow"><span class="hk">언제</span><span>${esc(p.use)}</span></div>
    <div class="hrow"><span class="hk warn">주의</span><span>${esc(p.note)}</span></div>
    ${p.pron ? `<div class="hrow"><span class="hk pron">발음</span><span>${esc(p.pron)}</span></div>` : ''}
    ${p.extra && p.source ? `<div class="small muted">출처: ${esc(p.source)}</div>` : ''}
  </div>`;
/** 예문 카드: ▶ 그 문장만 N번 듣기 (다시 누르면 멈춤, 또 누르면 이어서) */
const exampleCard = (p: ReturnType<typeof byDay>, i: number, hide = false) => {
  const e = p.ex[i], playing = listen.cur === i, n = Math.min(listen.heard[i] ?? 0, rounds());
  const ko = `${esc(e.ko)}${e.scene === 'AI' ? ' <span class="tag" title="원문 예문이 모자라 보충한 예문">보충</span>' : ''}`;
  const en = `<div class="en">${markPattern(e.en, p.p, esc)}</div><div class="snd">${soundHtml(e.en, esc)}</div>`;
  // 도감(룬 상세)에서는 한글을 먼저 크게 보여 주고 영어는 가려 둠
  const body = hide ? `<div class="ko-big">${ko}</div>${hideEn(`e${p.day}-${i}`, en)}` : `${en}<div class="ko">${ko}</div>`;
  return `<div class="card spell ${playing ? 'now' : ''}">
    <div class="srow"><div class="grow">${body}</div></div>
    <div class="sctl">
      <button class="play ${playing ? 'on' : ''}" data-act="sentence" data-i="${i}" aria-label="${playing ? '멈춤' : `이 문장 ${rounds()}번 듣기`}">${playing ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>' : ico('play')}</button>
      <div class="lc grow"><div class="bar mint"><i style="width:${Math.round((n / rounds()) * 100)}%"></i></div><span>${n === rounds() ? '✓ ' : ''}${n} / ${rounds()}</span></div>
    </div>
  </div>`;
};

// ───────── 새 룬 각인 4단계: ① 도전(먼저 말해 보기) → ② 익히기(설명·강세·듣기) → ③ 바꿔 말하기(내 상황) → ④ 각인
interface LearnSt { day: number; step: 0 | 1 | 2; reached: number; done: boolean; saved: boolean; ch: Run; swaps: Run[] }
let learn: LearnSt | null = null;
let loopToken = 0;
const rounds = () => st.listenRounds || 20;
/** 듣기: 문장마다 ▶를 누르면 그 문장만 설정 횟수(기본 20번) 반복. 다시 누르면 멈추고, 다음에 누르면 이어서 */
const listen = { ctx: '', heard: [0, 0, 0], cur: -1 };
function listenCtx(ctx: string) {
  if (listen.ctx === ctx) return;
  stopListen();
  listen.ctx = ctx; listen.heard = [0, 0, 0];
}
function stopListen() { loopToken++; stopAudio(); listen.cur = -1; }
async function toggleSentence(i: number, text: string) {
  if (listen.cur === i) { stopListen(); render(); return; }
  stopListen();
  if (listen.heard[i] >= rounds()) listen.heard[i] = 0; // 다 들은 문장을 다시 누르면 처음부터
  const token = ++loopToken;
  listen.cur = i; unlockAudio(); render();
  try {
    while (listen.heard[i] < rounds()) {
      const n = await playTimes(text, 1);
      if (token !== loopToken || n < 1) return;
      listen.heard[i]++; render();
      if (listen.heard[i] < rounds()) await new Promise((r) => setTimeout(r, 600));
      if (token !== loopToken) return;
    }
  } catch (e) {
    if (!/Abort/.test(errMsg(e))) toast(errMsg(e));
  } finally {
    if (token === loopToken) { listen.cur = -1; render(); }
  }
}
function startLearn(day: number) {
  const p = byDay(day), e = p.ex[0];
  const ch = newRun({ kind: 'challenge', day, en: e.en, ko: e.ko });
  const swaps = (['work', 'life'] as const).map((scene) => newRun({ kind: 'swap', day, scene }));
  [ch, ...swaps].forEach((r) => { r.typing = true; }); // 기본은 타이핑, 말로 하기도 가능
  learn = { day, step: 0, reached: 0, done: false, saved: false, ch, swaps };
  onFinish = () => {};
  listenCtx(`learn-${day}`);
  p.ex.forEach((x) => prefetchVoice(x.en));
  screen = 'learn'; render(); window.scrollTo(0, 0);
}
/** 배우기 화면에서 버튼이 속한 문제: ch = 도전, 0·1 = 바꿔 말하기 */
function learnRun(id: string): Run | null {
  if (!learn) return null;
  if (id === 'ch') return learn.ch;
  if (id === '0' || id === '1') return learn.swaps[Number(id)];
  return null;
}
function learnStep(n: 0 | 1 | 2) {
  if (!learn || n > learn.reached + 1) return;
  stopListen();
  learn.step = n; learn.reached = Math.max(learn.reached, n);
  if (n === 2) { const w = learn.swaps[0]; if (!w.task && !w.free && !w.loading) loadTask(w); }
  render(); window.scrollTo(0, 0);
}
async function finishLearn() {
  if (!learn || learn.saved) return;
  stopListen();
  learn.saved = true;
  try {
    const rune = await papi.learn(learn.day);
    runes.set(rune.day, rune);
    if (isExtra(rune.day)) today().extra = (today().extra ?? 0) + 1; else today().learned++;
    learn.done = true;
    gain(XP.learn + learn.swaps.filter((r) => r.saved).length * XP.apply);
    modal = modal || 'learned';
  } catch (e) { learn.saved = false; toast(errMsg(e)); }
  render(); window.scrollTo(0, 0);
}
/** 룬 각인하기: 바꿔 말하기를 하나도 안 했고 예문도 다 안 들었으면 한 번 확인 */
function engrave() {
  if (!learn) return;
  const heard = listen.heard.filter((n) => n >= rounds()).length;
  const swapped = learn.swaps.some((r) => r.done && r.grade !== 'again');
  if (!swapped && heard < 3 && modal !== 'engrave') { modal = 'engrave'; render(); return; }
  modal = '';
  finishLearn();
}
const sealedTablet = (label: string) => `<div class="tablet"><div class="d">${esc(label)}</div><div class="seal">? ? ?</div><div class="m">오늘의 룬은 아직 봉인 중</div></div>`;
function stepsBar(L: LearnSt) {
  const names = ['도전', '익히기', '바꿔 말하기', '각인'];
  return `<div class="steps4 lsteps">${names.map((n, i) => {
    const cls = L.done || i < L.step ? 'done' : i === L.step ? 'on' : '';
    const can = !L.done && i <= 2 && i <= L.reached + (L.ch.done ? 1 : 0) && i !== L.step;
    return `<span class="${cls}" ${can ? `data-act="lstep" data-n="${i}" role="button"` : ''}>${cls === 'done' ? '✓ ' : ''}${n}</span>`;
  }).join('')}</div>`;
}
function learnView() {
  if (!learn) return homeView();
  const p = byDay(learn.day), L = learn, rg = regionOf(p.chapter);
  const top = `<div class="topbar">${backBtn()}<div class="chip"><span class="grow">${p.extra ? '실전 룬 각인' : '룬 각인'}</span><span class="num">${dayLabel(p.day)}</span></div></div>`;
  const label = p.extra ? `${dayLabel(p.day)} · ${p.source ?? 'Craft'}` : `DAY ${p.day} · ${rg.name}`;
  if (L.done) {
    const n = L.swaps.filter((r) => r.saved).length;
    return layout(rg.bg, top, `${stepsBar(L)}<div class="card" style="text-align:center"><img src="${art('pe-hero-cast')}" alt="" style="height:180px;margin:0 auto">
        <div class="ttl" style="justify-content:center">룬 각인 완료!</div>
        <p style="margin:0">${n ? `내 문장 <b>${n}개</b>가 문장집에 들어갔어요. 복습 전투에도 섞여 나와요.<br>` : ''}10분 뒤 첫 전투에서 다시 만나요.</p></div>
      <div class="btn-row"><button class="btn" data-act="home">${ico('castle')}마을로</button>${n ? `<button class="btn plain" data-act="mymine">${ico('book')}내 문장 보기</button>` : ''}</div>`, tabletHtml(p, label));
  }
  // ① 도전
  if (L.step === 0) {
    return layout(rg.bg, top, `${stepsBar(L)}<div data-run="ch">${questionCard(L.ch)}</div>
      ${L.ch.done ? `<button class="btn mint" data-act="lstep" data-n="1">다음: 익히기</button>` : ''}`, L.ch.done ? tabletHtml(p, label) : sealedTablet(label));
  }
  // ② 익히기
  if (L.step === 1) {
    const heard = listen.heard.filter((n) => n >= rounds()).length;
    const ch = L.ch;
    const diff = ch.done ? `<div class="card"><div class="ttl" style="margin:0">${ch.grade === 'good' ? '도전 성공!' : '내 말과 정답'}</div>
      <div class="diff">${ch.typed && ch.typed !== '(모름)' && ch.grade !== 'good' ? `<div class="me">${esc(ch.typed)}</div>` : ''}<div class="ok">${markPattern(ch.q.kind === 'challenge' ? ch.q.en : '', p.p, esc)}</div>
      <div class="small">${esc(ch.check?.comment_ko || p.tip)}</div></div></div>` : '';
    return layout(rg.bg, top, `${stepsBar(L)}${diff}
      ${howCard(p)}
      <div class="ttl" style="margin:6px 0 0">예문 듣기 <span class="small muted" style="font-family:var(--body)"><span class="st">밑줄</span> 강세 · <span class="lk">‿</span> 이어 읽기</span></div>
      <div class="small muted" style="margin-top:-8px">▶를 누르면 그 문장을 ${rounds()}번 이어서 들려줘요. 다시 누르면 멈추고, 또 누르면 이어서 들어요.</div>
      ${p.ex.map((_, i) => exampleCard(p, i)).join('')}
      <div class="card row small"><span class="grow">${rounds()}번 다 들은 문장 <b>${heard}/3</b></span><span class="muted">바꿔 말하기를 하면 다 안 들어도 돼요</span></div>
      <button class="btn mint" data-act="lstep" data-n="2">다음: 바꿔 말하기</button>`, tabletHtml(p, label));
  }
  // ③ 바꿔 말하기: 예문에서 바꿀 부분을 보여 주고, 직장 → 생활 순서로 하나씩
  const ex = p.ex.find((e) => e.scene === 'W') ?? p.ex[p.ex.length - 1];
  const sl = slotOf(ex.en, p.p);
  const slotCard = `<div class="card" style="text-align:center"><div class="small muted">밑줄 친 부분만 바꾸면 내 문장</div>
    <div class="slotline">${esc(sl.before)}${sl.pat ? `<b class="pt">${esc(sl.pat)}</b>` : ''}${sl.slot.startsWith(' ') ? ' ' : ''}<span class="slot-u">${esc(sl.slot.trim())}</span>${esc(sl.after)}</div></div>`;
  const [w, l] = L.swaps;
  const skipped = w.typed === '(건너뜀)';
  const cards = `${skipped ? '' : `<div data-run="0">${questionCard(w, '내 상황 ① 직장')}</div>`}
    ${w.done ? `<div data-run="1">${questionCard(l, '내 상황 ② 생활 · 자유롭게')}</div>` : ''}`;
  const any = L.swaps.some((r) => r.done && r.grade !== 'again');
  return layout(rg.bg, top, `${stepsBar(L)}${slotCard}${cards}
    ${!w.done ? `<button class="link" data-act="skipswap">직장 상황은 건너뛰기</button>` : ''}
    <button class="btn ${any ? '' : 'plain'}" data-act="engrave" ${L.saved ? 'disabled' : ''}>${ico('rune')}룬 각인하기</button>`, tabletHtml(p, label));
}

// ───────── 전투 (복습)
interface BattleRes { day: number; grade: Grade; xp: number; saved: boolean }
interface BattleSt { queue: Rune[]; i: number; run: Run; combo: number; comboBefore: number; results: BattleRes[]; hit: '' | 'hit' | 'gone'; dmg: number }
let battle: BattleSt | null = null;
function startBattle() {
  const queue = battleQueue(runes.values(), now());
  if (!queue.length) { toast('지금은 싸울 잊음이가 없어요'); return; }
  battle = { queue, i: 0, run: newRun(reviewQuestion(queue[0], rnd)), combo: 0, comboBefore: 0, results: [], hit: '', dmg: 0 };
  setupBattleRun();
  screen = 'battle'; render(); window.scrollTo(0, 0);
}
function setupBattleRun() {
  if (!battle) return;
  const b = battle, r = b.run;
  b.hit = '';
  b.comboBefore = b.combo;
  // 채점이 바뀌어도(이의 제기) 다시 계산되게, 이 문제의 결과는 매번 새로 만듦. 서버 저장은 '다음'을 누를 때
  onFinish = (done) => {
    const g = done.grade!;
    b.combo = g === 'good' ? b.comboBefore + 1 : 0;
    st.bestCombo = Math.max(st.bestCombo, b.combo);
    b.hit = g === 'good' ? 'gone' : g === 'hard' ? 'hit' : '';
    const xp = XP[g] + (g === 'good' ? Math.min(b.combo * XP.combo, 10) : 0) + (done.q.kind === 'apply' && g === 'good' ? XP.apply : 0) + (done.q.kind === 'speak' && g !== 'again' && !done.typing ? XP.speak : 0);
    b.dmg = g === 'again' ? 0 : xp;
    b.results[b.i] = { day: b.queue[b.i].day, grade: g, xp, saved: false };
  };
  if (r.q.kind === 'apply') loadTask(r);
  if (r.q.kind === 'listen') say(r.q.en, 1, r);
  const nx = b.queue[b.i + 1];
  if (nx) byDay(nx.day).ex.forEach((e) => prefetchVoice(e.en));
}
/** 지금 문제의 채점을 서버에 저장 (한 번만) */
function commitBattle() {
  const res = battle?.results[battle.i];
  if (!res || res.saved) return;
  res.saved = true;
  today().reviewed++;
  papi.review(res.day, res.grade).then((nr) => { runes.set(nr.day, nr); gain(res.xp); render(); }).catch((e) => toast(errMsg(e)));
}
function nextBattle() {
  if (!battle) return;
  commitBattle();
  if (battle.i + 1 >= battle.queue.length) { modal = 'battleEnd'; render(); return; }
  battle.i++;
  battle.run = newRun(reviewQuestion(battle.queue[battle.i], rnd));
  setupBattleRun();
  render(); window.scrollTo(0, 0);
}
function battleView() {
  if (!battle) return homeView();
  const b = battle, rune = b.queue[b.i], stage = rune.stage;
  const hpPct = b.run.done ? (b.run.grade === 'good' ? 0 : b.run.grade === 'hard' ? 45 : 100) : 100;
  const dots = b.queue.length <= 12
    ? `<span class="dots">${b.queue.map((_, k) => `<i class="${k < b.i ? (b.results[k]?.grade === 'good' ? 'ok' : 'ng') : k === b.i ? 'cur' : ''}"></i>`).join('')}</span>`
    : '';
  const top = `<div class="topbar">${backBtn()}<div class="chip"><span class="grow">잊음이 전투</span>${dots}<span class="num">${b.i + 1}/${b.queue.length}</span></div></div>
    <div class="enemy"><span class="chip dark" style="font-size:14px"><span class="tag" style="background:${tierOf(stage).color}">${tierOf(stage).name}</span>${monsterName(stage)} · ${dayLabel(rune.day)}</span><div class="bar hp"><i style="width:${hpPct}%"></i></div></div>
    <div class="arena"><img class="mon ${b.hit}" src="${art(monsterOf(stage))}" alt="${monsterName(stage)}">
      ${b.combo >= 2 ? `<div class="pop combo">x${b.combo}<small>COMBO</small></div>` : ''}
      ${b.run.done && b.dmg ? `<div class="pop dmg">+${b.dmg}<small>XP</small></div>` : ''}</div>`;
  return layout('pe-bg-battle', top, `${questionCard(b.run)}
    ${b.run.done ? `<button class="btn" data-act="bnext">${b.i + 1 < b.queue.length ? `${ico('sword')}다음 잊음이` : '전투 끝내기'}</button>` : ''}`);
}

// ───────── 보스전
/** 보스전: 객관식 5문제 → 마지막 일격 이야기 미션 3줄 (AI가 이야기를 지어 줌, 안 되면 예문으로) */
interface BossSt { chapter: number; runs: Run[]; i: number; good: number; done: boolean; story: Promise<void> | null; waiting: boolean }
let boss: BossSt | null = null;
const BOSS_TOTAL = BOSS_MC + STORY_LINES;
function startBoss(chapter: number) {
  boss = { chapter, runs: bossQuiz(chapter, rnd, BOSS_MC).map(newRun), i: 0, good: 0, done: false, story: null, waiting: false };
  const B = boss, days = storyDays(chapter, rnd);
  B.story = papi.story(days.map((d) => ({ p: byDay(d).p, m: byDay(d).m })))
    .catch(() => storyFallback(days, rnd))
    .then((lines) => { lines.forEach((l, k) => { const r = newRun({ kind: 'story', day: days[k], en: l.en, ko: l.ko, line: k }); r.typing = false; B.runs.push(r); }); });
  onFinish = (r) => { if (r.grade === 'good') boss!.good++; };
  const q = boss.runs[0].q; if (q.kind === 'listen') say(q.en);
  screen = 'boss'; render(); window.scrollTo(0, 0);
}
function bossView() {
  if (!boss) return homeView();
  const B = boss, rg = regionOf(B.chapter);
  if (B.done) {
    const win = B.good >= BOSS_PASS;
    return layout('pe-bg-battle', `<div class="topbar">${backBtn()}<div class="chip">${esc(rg.name)} 보스전</div></div>`,
      `<div class="card" style="text-align:center"><img src="${art(win ? 'pe-hero-cast' : 'pe-face-sad')}" alt="" style="height:170px;margin:0 auto">
        <div class="ttl" style="justify-content:center">${win ? '보스 처치!' : '아쉽게 졌어요'}</div>
        <div class="big-n">${B.good} / ${BOSS_TOTAL}</div>
        <p style="margin:6px 0 0">${win ? `칭호 <b>${esc(rg.title)}</b> 획득! ${B.chapter < 8 ? `<br>${esc(regionOf(B.chapter + 1).name)}(으)로 가는 길이 열렸어요.` : '<br>룬 대륙의 모든 보스를 물리쳤어요!'}` : `${BOSS_TOTAL}개 중 ${BOSS_PASS}개 이상 맞혀야 이겨요. 도감에서 헷갈린 룬을 다시 보고 도전해요.`}</p></div>
      <button class="btn" data-act="home">${ico('castle')}마을로</button>`);
  }
  const run = B.runs[B.i];
  if (!run || B.waiting) return layout('pe-bg-battle', `<div class="topbar">${backBtn('home', '그만하기')}<div class="chip">${esc(rg.name)} 보스전</div></div>`,
    `<div class="qcard"><span class="ty">마지막 일격 · 이야기 미션</span><div class="spin"></div><div class="muted" style="text-align:center">망각의 왕이 이야기를 꺼내는 중…</div></div>`);
  const q = run.q;
  const story = q.kind === 'story' ? `<div class="card story">${B.runs.filter((r) => r.q.kind === 'story').map((r) => { const x = r.q as Extract<Question, { kind: 'story' }>; return `<p class="${r === run ? 'cur' : r.done ? 'ok' : ''}">${r.done ? (r.grade === 'again' ? '✗ ' : '✓ ') : r === run ? '▶ ' : ''}${esc(x.ko)}</p>`; }).join('')}</div>
    <div class="small muted" style="text-align:center;margin-top:-4px">이 지역 룬으로 이야기를 영어로 들려주세요. 한 줄씩 말하면 돼요.</div>` : '';
  const top = `<div class="topbar">${backBtn('home', '그만하기')}<div class="chip"><span class="grow">${esc(rg.name)} 보스전</span><span class="num">${B.i + 1}/${BOSS_TOTAL}</span></div></div>
    <div class="enemy"><span class="chip dark" style="font-size:14px">${ico('crown')}망각의 왕</span><div class="bar hp"><i style="width:${Math.max(0, 100 - (B.good / BOSS_PASS) * 100)}%"></i></div></div>
    <div class="arena"><img class="mon ${run.done && run.grade === 'good' ? 'hit' : ''}" src="${art('pe-mon-3')}" alt="보스"></div>`;
  return layout('pe-bg-battle', top, `${story}${questionCard(run, q.kind === 'story' ? `마지막 일격 · 이야기 ${q.line + 1}/${STORY_LINES}` : undefined)}
    ${run.done ? `<button class="btn" data-act="bossnext">${B.i + 1 < BOSS_TOTAL ? (B.i + 1 === BOSS_MC ? '마지막 일격: 이야기 미션' : '다음 공격') : '결과 보기'}</button>` : ''}`);
}
async function bossNext() {
  if (!boss) return;
  const B = boss;
  if (B.i + 1 < BOSS_TOTAL) {
    B.i++;
    if (!B.runs[B.i]) { B.waiting = true; render(); await B.story; B.waiting = false; }
    const q = B.runs[B.i]?.q; if (q?.kind === 'listen') say(q.en);
    render(); window.scrollTo(0, 0); return;
  }
  boss.done = true;
  if (boss.good >= BOSS_PASS && !st.bossCleared.includes(boss.chapter)) {
    st.bossCleared = [...st.bossCleared, boss.chapter].sort((a, b) => a - b);
    saveState();
    gain(XP.boss);
  }
  render(); window.scrollTo(0, 0);
}

// ───────── 실력 테스트 (새 지역 입구): 패턴마다 순서 맞추기 1문제, 맞힌 패턴은 실버에서 시작
interface SkipSt { chapter: number; runs: Run[]; i: number; done: boolean; saved: number }
let skip: SkipSt | null = null;
function startSkip(chapter: number) {
  const days = CHAPTERS[chapter - 1].days.filter((d) => !runes.has(d));
  skip = { chapter, runs: days.map((d) => newRun(makeOrder(d, Math.floor(rnd() * 3), rnd))), i: 0, done: false, saved: 0 };
  onFinish = () => {};
  screen = 'skip'; render(); window.scrollTo(0, 0);
}
async function skipNext() {
  if (!skip) return;
  if (skip.i + 1 < skip.runs.length) { skip.i++; render(); window.scrollTo(0, 0); return; }
  skip.done = true;
  const pass = skip.runs.filter((r) => r.grade === 'good').map((r) => r.q.day);
  if (pass.length) {
    try { const got = await papi.skip(pass); got.forEach((r) => runes.set(r.day, r)); skip.saved = got.length; gain(got.length * 5); } catch (e) { toast(errMsg(e)); }
  }
  render();
}
function skipView() {
  if (!skip) return homeView();
  const S = skip, rg = regionOf(S.chapter);
  const top = `<div class="topbar">${backBtn('home', '그만하기')}<div class="chip"><span class="grow">실력 테스트</span><span class="num">${S.done ? S.runs.length : S.i + 1}/${S.runs.length}</span></div></div>`;
  if (S.done) {
    return layout(rg.bg, top, `<div class="card" style="text-align:center"><img src="${art('pe-face-wow')}" alt="" style="height:140px;margin:0 auto">
        <div class="ttl" style="justify-content:center">실력 테스트 끝</div><div class="big-n">${S.saved} / ${S.runs.length}</div>
        <p style="margin:6px 0 0">맞힌 ${S.saved}개는 <b>실버 룬</b>으로 바로 도감에 들어갔어요. 3일 뒤 전투에서 정말 아는지 확인해요.<br>틀린 패턴은 하루에 하나씩 차근차근 배워요.</p></div>
      <button class="btn" data-act="home">${ico('castle')}마을로</button>`);
  }
  const run = S.runs[S.i];
  return layout(rg.bg, top, `<div class="card small">이미 아는 패턴은 건너뛰어요. 맞힌 패턴은 실버에서 시작, 틀린 패턴은 하나씩 배워요.</div>
    ${questionCard(run, `DAY ${run.q.day} · ${byDay(run.q.day).p}`)}
    ${run.done ? `<button class="btn" data-act="skipnext">${S.i + 1 < S.runs.length ? '다음' : '결과 보기'}</button>` : ''}
    ${S.i > 0 && !run.done ? `<button class="link" data-act="skipstop">여기까지 하고 결과 보기</button>` : ''}`);
}

// ───────── 마을 (홈)
function npcLine(): string {
  const lock = learnLock(progress(), now());
  const due = dueLeft();
  const ready = bossReady(progress());
  if (!st.seenIntro) return '어서 와, 견습 룬술사! 이 대륙의 패턴 하나하나가 룬이야. 하루에 하나씩 새기고, 잊을 때쯤 찾아오는 잊음이들에게서 지켜 내자!';
  if (due) return `흐려진 룬 <b>${due}개</b>를 잊음이들이 노리고 있어. 먼저 구해 줄래?`;
  if (ready) return `${esc(regionOf(ready).name)}의 룬을 모두 모았구나. <b>보스</b>가 나타났어!`;
  if (lock.ok) return `오늘의 새 룬은 <b>DAY ${lock.day}</b>야. 새겨 볼까?`;
  if (lock.why === 'today') return `오늘 몫은 끝! 내일 <b>DAY ${lock.day}</b>가 기다리고 있어. 도감에서 룬을 다시 들어 봐도 좋아.`;
  if (lock.why === 'boss') return `다음 지역으로 가려면 ${esc(regionOf(lock.chapter!).name)}의 보스를 물리쳐야 해. 룬이 모두 브론즈가 되면 나타나!`;
  if (lock.why === 'done') return '100개의 룬을 모두 모았어! 이제 잊음이에게서 지켜 내기만 하면 돼.';
  return '오늘도 한 걸음씩!';
}
function homeView() {
  const lv = level(), ch = curChapter(), rg = regionOf(ch);
  const due = dueLeft(), lock = learnLock(progress(), now()), ready = bossReady(progress());
  const got = CHAPTERS[ch - 1].days.filter((d) => runes.has(d)).length;
  const d = today();
  const quests = QUESTS.map((q) => {
    const n = Math.min(q.goal, q.progress(d, due)), done = d.claimed.includes(q.id) || n >= q.goal;
    return `<button class="quest ${done ? 'done' : ''}" data-act="quest" data-q="${q.id}"><span class="box">${done ? ico('check') : ''}</span><span class="q">${esc(q.label)}</span><em>${done ? '완료' : `${n}/${q.goal}`}</em>${done ? '' : '<span class="go">›</span>'}</button>`;
  }).join('');
  const startCh = chapterStart(runes);
  let main = '';
  if (due) main = `<button class="btn pink" data-act="battle">${ico('sword')}전투 시작<span class="n">${Math.min(due, 30)}</span></button>`;
  else if (ready) main = `<button class="btn lav" data-act="boss" data-c="${ready}">${ico('crown')}${esc(regionOf(ready).name)} 보스 도전</button>`;
  else if (lock.ok) main = `<button class="btn" data-act="learn">${ico('rune')}새 룬 각인 · DAY ${lock.day}</button>`;
  else main = `<button class="btn plain" data-act="tab" data-t="dex">${ico('book')}도감에서 룬 다시 듣기</button>`;
  const nd = lock.day || nextDay(runes);
  const nextCard = nd && !lock.ok ? `<div class="card lav nextrune"><div class="grow"><div class="small muted">다음 룬 · DAY ${nd} · ${lock.ok ? '' : lock.why === 'battle' ? '전투를 마치면 열려요' : lock.why === 'today' ? '내일 열려요' : lock.why === 'boss' ? '보스를 물리치면 열려요' : ''}</div><div class="p">${esc(byDay(nd).p)}</div></div>${ico('lock')}</div>` : '';
  const skipBtn = startCh && lock.ok && startCh > 1 ? `<button class="btn plain sm" style="width:100%" data-act="skip" data-c="${startCh}">${ico('bolt')}이 지역 실력 테스트 (아는 패턴 건너뛰기)</button>` : '';
  const top = `<div class="hud">
      <div class="ava"><img src="${art('pe-face-happy')}" alt=""></div>
      <div class="me"><div class="l1"><span class="lv">LV ${lv.lv}</span><span class="nm">${esc(me?.name ?? '룬술사')}</span><span class="tt">${esc(titleOf())}</span></div><div class="bar"><i style="width:${Math.round((lv.cur / lv.need) * 100)}%"></i></div></div>
      <span class="pill streak">${ico('flame')}${st.streak}</span>
      <button class="iconbtn" data-act="tab" data-t="settings" aria-label="설정">${ico('gear')}</button>
    </div>
    <span class="chip dark region">${esc(rg.name)} <span class="num">${got} / ${CHAPTERS[ch - 1].days.length}</span></span>`;
  return layout(rg.bg, top, `
    <div class="card dialog"><img src="${art(rg.npc)}" alt=""><span class="who">${esc(rg.npcName)}</span><p>${npcLine()}</p></div>
    ${main}
    <div class="card"><div class="ttl">오늘의 퀘스트</div>${quests}</div>
    ${nextCard}${skipBtn}
    ${extraWaiting(runes).length ? `<button class="card nextrune" data-act="realtab" style="text-align:left;background:var(--mint-l)"><span class="grow"><span class="small" style="display:block">나의 실전 룬</span><span class="p" style="display:block">새 룬 ${extraWaiting(runes).length}개 도착</span></span>${ico('rune')}</button>` : ''}`);
}

// ───────── 배우기 탭 (오늘의 룬)
function learnTabView() {
  const lock = learnLock(progress(), now());
  const day = lock.day || nextDay(runes);
  const rg = regionOf(curChapter());
  if (learnMode === 'real' && EXTRA_DAYS.length) return realView();
  const top = `<div class="topbar"><div class="chip"><span class="grow">룬 각인</span><span class="num">${coreCount()}/${TOTAL}</span></div></div>${learnSeg()}`;
  if (!day) return layout(rg.bg, top, `<div class="card">100개의 룬을 모두 모았어요! 도감과 전투로 기억을 지켜 주세요.</div>`);
  const p = byDay(day);
  const why = lock.ok ? '' : lock.why === 'battle' ? `먼저 잊음이 ${dueLeft()}마리를 물리쳐야 새 룬을 새길 수 있어요.` : lock.why === 'today' ? `오늘 몫(${st.perDay}개)을 다 배웠어요. 내일 만나요! 하루 개수는 설정에서 바꿀 수 있어요.` : lock.why === 'boss' ? `${esc(regionOf(lock.chapter!).name)} 보스를 먼저 물리쳐야 해요.` : '';
  const btn = lock.ok ? `<button class="btn" data-act="learn">${ico('rune')}각인 시작</button>`
    : lock.why === 'battle' ? `<button class="btn pink" data-act="battle">${ico('sword')}전투하러 가기</button>`
    : lock.why === 'boss' && bossReady(progress()) ? `<button class="btn lav" data-act="boss" data-c="${bossReady(progress())}">${ico('crown')}보스 도전</button>` : '';
  const todayList = [...runes.values()].filter((r) => kstDay(r.learned_at) === kstDay()).map((r) => `<button class="card spell" data-act="open" data-d="${r.day}" style="text-align:left"><span class="play">${ico('rune')}</span><span class="grow"><span class="en" style="display:block">${esc(byDay(r.day).p)}</span><span class="ko">${esc(byDay(r.day).m)}</span></span></button>`).join('');
  return layout(rg.bg, top, `${why ? `<div class="card">${why}</div>` : ''}${btn}
    ${todayList ? `<div class="ttl" style="margin-top:6px">오늘 새긴 룬</div>${todayList}` : ''}`, tabletHtml(p, `${lock.ok ? '오늘의 룬' : '다음 룬'} · DAY ${p.day}`, false));
}

/** 배우기 탭 위쪽 전환: DAY 학습(기본 100개) / 실전 룬(Craft 노트) */
function learnSeg() {
  if (!EXTRA_DAYS.length) return '';
  const wait = extraWaiting(runes).length;
  return `<div class="seg learnseg"><button class="${learnMode === 'day' ? 'on' : ''}" data-act="learnmode" data-m="day">DAY 학습</button><button class="${learnMode === 'real' ? 'on' : ''}" data-act="learnmode" data-m="real">실전 룬${wait ? ` <span class="pill">${wait}</span>` : ''}</button></div>`;
}
/** 나의 실전 룬: Craft '영어 표현 노트'의 '오늘의 패턴' 문서에서 매주 추가. 하루 개수·보스와 상관없이 언제든 각인. 최신이 위 */
function realView() {
  const rg = regionOf(EXTRA_CHAPTER);
  const learned = EXTRA_DAYS.filter((d) => runes.has(d)).length;
  const top = `<div class="topbar"><div class="chip"><span class="grow">실전 룬</span><span class="num">${learned}/${EXTRA_DAYS.length}</span></div></div>${learnSeg()}`;
  const rows = [...EXTRA_DAYS].reverse().map((d) => {
    const p = byDay(d), r = runes.get(d);
    const right = r ? `<span class="tag" style="background:${tierOf(r.stage).color};align-self:center">${tierOf(r.stage).name}</span>` : `<span class="tag" style="background:var(--mint);align-self:center">각인</span>`;
    return `<button class="card spell" data-act="${r ? 'open' : 'learnextra'}" data-d="${d}" style="text-align:left">
      <span class="srow"><span class="grow"><span class="small muted" style="display:block">${esc(dayLabel(d))} · ${esc(p.source ?? '')}</span><span class="en" style="display:block">${esc(p.p)}</span><span class="ko">${esc(p.m)}</span></span>${right}</span></button>`;
  }).join('');
  return layout(rg.bg, top, `<div class="card lav small">Craft '영어 표현 노트'의 '오늘의 패턴'에서 매주 금요일 저녁에 추가돼요. DAY 진도·하루 개수와 상관없이 언제든 새길 수 있고, 새긴 뒤에는 전투에 함께 나와요.</div>${rows}`);
}

// ───────── 도감
function dexView() {
  const ch = dexChapter || curChapter();
  const c = CHAPTERS[ch - 1], rg = regionOf(ch);
  const t = now(), nd = nextDay(runes);
  const slots = c.days.map((d) => {
    const r = runes.get(d);
    if (!r) return `<button class="slot ${d === nd || isExtra(d) ? 'next' : 'lock'}" data-act="open" data-d="${d}" aria-label="${dayLabel(d)}"><span class="dn">${isExtra(d) ? EXTRA_DAYS.indexOf(d) + 1 : d}</span>${d === nd ? `${gem('#ffffff')}<span class="tn">다음</span>` : isExtra(d) ? `${gem('#ffffff')}<span class="tn">새 룬</span>` : '<b>?</b>'}</button>`;
    const tr = tierOf(r.stage);
    return `<button class="slot ${r.due <= t ? 'fade' : ''}" data-act="open" data-d="${d}" aria-label="${dayLabel(d)} ${tr.name}"><span class="dn">${isExtra(d) ? EXTRA_DAYS.indexOf(d) + 1 : d}</span>${gem(tr.color)}<span class="tn">${tr.name}</span></button>`;
  }).join('');
  const counts = ALL_TIERS.map((tr) => ({ tr, n: [...runes.values()].filter((r) => tierOf(r.stage).key === tr.key).length }));
  const top = `<div class="topbar"><div class="chip"><span class="grow">룬 도감</span><span class="num">${coreCount()}/${TOTAL}</span></div></div>
    <div class="tabs"><button class="${dexMine ? 'on' : ''}" data-act="dexmine">${ico('scroll')}내 문장 ${mine.length}</button>${REGIONS.map((r) => `<button class="${!dexMine && r.no === ch ? 'on' : ''}" data-act="dexch" data-c="${r.no}">${r.no} ${esc(r.name)}</button>`).join('')}</div>`;
  if (dexMine) return layout(rg.bg, top, mineList(mine, true));
  return layout(rg.bg, top, `<div class="card"><div class="ttl" style="margin:0">${esc(rg.name)}</div>
      <div class="small muted" style="margin:0 0 10px">${esc(c.title)}${ch === EXTRA_CHAPTER ? '' : ` · DAY ${c.days[0]}–${c.days[c.days.length - 1]}`}</div>
      <div class="slots">${slots}</div>
      ${st.bossCleared.includes(ch) ? `<div class="small" style="margin-top:10px">${ico('crown')} 보스 처치 · 칭호 ${esc(rg.title)}</div>` : ''}
      ${ch === EXTRA_CHAPTER ? '<div class="small muted" style="margin-top:10px">Craft ‘영어 표현 노트’의 ‘오늘의 패턴’에서 매주 금요일 저녁에 새 룬이 추가돼요. 보스는 없어요.</div>' : ''}</div>
    <div class="card"><div class="legend">${counts.map(({ tr, n }) => `<span><i style="--c:${tr.color}"></i>${tr.name} ${n}</span>`).join('')}<span><b style="color:var(--red)">!</b> 흐려진 룬</span></div></div>
    ${dexCards(c.days)}`);
}
/** 도감 카드: 한글 뜻을 크게, 영어 패턴은 가려 두고 눌러서 확인 */
function dexCards(days: number[]) {
  const t = now();
  const got = days.filter((d) => runes.has(d)).sort((a, b) => runes.get(a)!.due - runes.get(b)!.due);
  if (!got.length) return '';
  const rows = got.map((d) => {
    const p = byDay(d), r = runes.get(d)!, tr = tierOf(r.stage);
    const next = r.due <= t ? '<b style="color:var(--red)">지금 흐려짐!</b>' : `다음 출현 ${when(r.due)}`;
    return `<div class="card dexc">
      <div class="row"><span class="tag" style="background:${tr.color}">${tr.name}</span><span class="small muted">${esc(dayLabel(d))}</span><span class="grow"></span><span class="small">${next}</span></div>
      <div class="ko-big">${esc(p.m)}</div>
      ${hideEn(`p${d}`, `<div class="en">${esc(p.p)}</div>`)}
      <div class="row" style="justify-content:flex-end"><button class="link" data-act="open" data-d="${d}">자세히 ›</button></div></div>`;
  }).join('');
  return `<button class="btn mint" data-act="cards" data-days="${got.join(',')}">${ico('rune')}카드로 떠올리기 · ${got.length}장</button>
    <div class="row" style="justify-content:space-between;margin-top:4px"><span class="ttl" style="margin:0">새긴 룬 ${got.length} · 흐려질 순서</span>${enToggle()}</div>${rows}`;
}

/** 나의 문장 목록 (도감 '내 문장' 탭, 룬 상세) */
function mineList(list: Mine[], intro: boolean) {
  const rows = list.map((m) => `<div class="card mine"><button class="play" data-act="saymine" data-id="${m.id}" aria-label="듣기">${ico('play')}</button>
    <div class="grow">${m.ko ? `<div class="ko-big">${esc(m.ko)}</div>` : ''}${hideEn(`m${m.id}`, `<div class="en">${markPattern(m.en, byDay(m.day).p, esc)}</div>`)}<div class="small muted"><button class="link inline" data-act="open" data-d="${m.day}">${dayLabel(m.day)}</button> · ${m.scene === 'work' ? '직장' : '생활'} · ${when2(m.created_at)}</div></div>
    <button class="iconbtn x" data-act="delmine" data-id="${m.id}" aria-label="지우기">×</button></div>`).join('');
  return `${intro ? `<div class="card lav small">바꿔 말하기로 만든 <b>내 문장</b>이 모여요. 복습 전투에서 두 번에 한 번은 교재 예문 대신 내 문장이 나와요.</div>${list.length ? `<div class="row" style="justify-content:flex-end">${enToggle()}</div>` : ''}` : ''}
    ${rows || '<div class="card small muted">아직 없어요. 새 룬을 각인할 때 \'바꿔 말하기\'를 하면 여기에 쌓여요.</div>'}`;
}
const when2 = (t: number) => { const d = kstDay(t); return d === kstDay() ? '오늘' : d === kstDay(now() - 86400_000) ? '어제' : `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`; };

// ───────── 룬 상세
let runePractice: Run | null = null;
/** 룬 상세 좌우 넘기기: 같은 지역 안에서 이전·다음 룬 */
const runeSibling = (day: number, dir: -1 | 1) => { const ds = CHAPTERS[byDay(day).chapter - 1].days, i = ds.indexOf(day); return ds[i + dir] ?? 0; };
function runeNav(day: number) {
  const a = runeSibling(day, -1), b = runeSibling(day, 1);
  return `<div class="runenav">${a ? `<button class="btn sm plain" data-act="open" data-d="${a}" data-dir="-1">‹ ${esc(dayLabel(a))}</button>` : '<span></span>'}<span class="small muted">옆으로 밀어서 넘기기</span>${b ? `<button class="btn sm plain" data-act="open" data-d="${b}" data-dir="1">${esc(dayLabel(b))} ›</button>` : '<span></span>'}</div>`;
}
let slideDir = 0; // 넘긴 방향 (그릴 때 미끄러지는 효과)

// ───────── 플래시카드: 한글 보고 영어 떠올리기. 오른쪽 = 알아요, 왼쪽 = 헷갈려요(다음 전투에 바로 나옴)
interface Deck { days: number[]; i: number; flipped: boolean; known: number[]; unsure: number[] }
let deck: Deck | null = null;
function startCards(days: number[]) {
  if (!days.length) return;
  deck = { days, i: 0, flipped: false, known: [], unsure: [] };
  screen = 'cards'; render(); window.scrollTo(0, 0);
}
function swipeCard(ok: boolean) {
  if (!deck || deck.i >= deck.days.length) return;
  const d = deck.days[deck.i];
  (ok ? deck.known : deck.unsure).push(d);
  if (!ok) papi.soon([d]).then((list) => { list.forEach((r) => runes.set(r.day, r)); }).catch((e) => toast(errMsg(e)));
  deck.i++; deck.flipped = false; slideDir = ok ? 1 : -1;
  render();
}
function cardsView() {
  const dk = deck!, rg = regionOf(curChapter());
  const top = `<div class="topbar">${backBtn('tab', '도감으로', 'data-t="dex"')}<div class="chip"><span class="grow">카드로 떠올리기</span><span class="num">${Math.min(dk.i + 1, dk.days.length)} / ${dk.days.length}</span></div></div>`;
  if (dk.i >= dk.days.length) {
    const n = dk.unsure.length;
    return layout(rg.bg, top, `<div class="card" style="text-align:center"><img class="pi" style="width:64px;height:64px;margin:0 auto" src="${art('pi-rune')}" alt=""><div class="ttl" style="justify-content:center">다 넘겼어요!</div>
      <p style="margin:0">알아요 <b>${dk.known.length}</b> · 헷갈려요 <b>${n}</b></p>
      <p class="small muted" style="margin:6px 0 0">${n ? '헷갈린 룬은 등급은 그대로 두고, 지금 바로 전투에 나오게 했어요. 전투에서 정식으로 채점돼요.' : '모두 떠올렸어요. 잊을 때쯤 전투에서 다시 만나요.'}</p></div>
      ${n ? `<button class="btn pink" data-act="battle">${ico('sword')}헷갈린 룬 ${n}개 전투하기</button><button class="btn plain" data-act="cards" data-days="${dk.unsure.join(',')}">헷갈린 카드만 다시 넘기기</button>` : ''}
      <button class="btn plain" data-act="tab" data-t="dex">${ico('book')}도감으로</button>`);
  }
  const d = dk.days[dk.i], p = byDay(d), r = runes.get(d), tr = r ? tierOf(r.stage) : null, e = p.ex[0];
  const face = dk.flipped
    ? `<div class="fc-en">${esc(p.p)}</div><div class="fc-ex"><div class="en">${markPattern(e.en, p.p, esc)}</div><div class="ko">${esc(e.ko)}</div></div>
       <button class="iconbtn fc-play" data-act="fcplay" aria-label="듣기">${ico('play')}</button>`
    : `<div class="fc-ko">${esc(p.m)}</div><div class="fc-hint">예: ${esc(e.ko)}</div><div class="fc-tap">${ico('eye')}눌러서 뒤집기</div>`;
  return layout(rg.bg, top, `
    <div class="fstage"><div class="fcard ${dk.flipped ? 'back' : ''} ${slideDir ? 'in' : ''}" data-act="flip">
      <div class="row">${tr ? `<span class="tag" style="background:${tr.color}">${tr.name}</span>` : ''}<span class="small muted">${esc(dayLabel(d))}</span></div>
      ${face}
      <div class="fc-mark no">헷갈려요</div><div class="fc-mark yes">알아요</div>
    </div></div>
    <div class="fbtns"><button class="btn pink" data-act="fcno">‹ 헷갈려요</button><button class="btn mint" data-act="fcyes">알아요 ›</button></div>
    <p class="small muted" style="text-align:center;margin:0">카드를 오른쪽으로 밀면 알아요, 왼쪽으로 밀면 헷갈려요</p>`);
}
function runeView() {
  const p = byDay(runeDay), r = runes.get(runeDay), rg = regionOf(p.chapter);
  const top = `<div class="topbar">${backBtn('tab', '도감으로', 'data-t="dex"')}<div class="chip"><span class="grow">${dayLabel(p.day)}</span>${r ? `<span class="tag" style="background:${tierOf(r.stage).color};font-size:12px">${tierOf(r.stage).name}</span>` : ''}</div></div>`;
  if (!r) return layout(rg.bg, top, p.extra
    ? `${howCard(p)}<button class="btn" data-act="learnextra" data-d="${p.day}">${ico('rune')}지금 각인하기</button>`
    : `<div class="card">아직 새기지 않은 룬이에요. 순서가 되면 마을에서 각인할 수 있어요.</div>${howCard(p)}${runeNav(p.day)}`, tabletHtml(p, rg.name));
  const wait = r.due <= now() ? '지금 잊음이가 노리는 중!' : `다음 전투: ${when(r.due)}`;
  listenCtx(`rune-${p.day}`);
  return layout(rg.bg, top, `<div class="card row"><span class="grow">${starsOf(r.stage)}</span><span class="small">${wait}</span></div>
    ${howCard(p)}
    <div class="row" style="justify-content:space-between;margin:2px 0 -4px"><span class="ttl" style="margin:0">예문 · 한글 보고 먼저 말해 보기</span>${enToggle()}</div>
    ${p.ex.map((_, i) => exampleCard(p, i, true)).join('')}
    ${mineOf(p.day).length ? `<div class="ttl" style="margin:6px 0 0">내 문장</div>${mineList(mine.filter((m) => m.day === p.day), false)}` : ''}
    <div class="small muted" style="text-align:center">복습 ${r.reviews}번 · 잊은 횟수 ${r.lapses}번</div>${runeNav(p.day)}`, tabletHtml(p, rg.name));
}
function when(ms: number) {
  const m = Math.round((ms - now()) / 60000);
  if (m < 60) return `${Math.max(1, m)}분 뒤`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h}시간 뒤` : `${Math.round(h / 24)}일 뒤`;
}

// ───────── 모험 일지 (1탄 일지와 같은 방식: 잔디 + 연속 + 기간별 학습량)
const pi = (n: string) => `<img class="pi" src="${art(`pi-${n}`)}" alt="">`;
function journalView() {
  const td = kstDay();
  const h = mergedHistory(st.history, [...runes.values()].map((r) => r.learned_at), mine.map((m) => m.created_at));
  const s = streaks(h, td);
  const year = jYear || Number(td.slice(0, 4));
  const years = [...new Set([...Object.keys(h).map((k) => Number(k.slice(0, 4))), Number(td.slice(0, 4))])].sort();
  const b = bars(h, jPeriod, td), sum = breakdown(h, jPeriod, td);
  const sel = jDay ? h[jDay] : undefined;
  const P: [Period, string][] = [['week', '주'], ['month', '월'], ['year', '년'], ['all', '전체']];
  const rg = regionOf(curChapter());
  const top = `<div class="topbar"><div class="chip"><span class="grow">모험 일지</span><span class="num">${s.active}일</span></div></div>`;
  const info = jDay
    ? `<b>${Number(jDay.slice(5, 7))}월 ${Number(jDay.slice(8))}일</b> · ${sel && amount(sel) + sel.s ? `새 룬 ${sel.c} · 복습 ${sel.r} · 내 문장 ${sel.m} · 말하기 ${sel.s}` : '이날은 쉬었어요'}`
    : '칸을 누르면 그날 기록을 볼 수 있어요';
  return layout(rg.bg, top, `
    <div class="card jcard">
      <div class="ttl">${pi('calendar')}공부한 날</div>
      <div class="row jtop"><div class="seg sm">${years.map((y) => `<button class="${y === year ? 'on' : ''}" data-act="jyear" data-y="${y}">${y}</button>`).join('')}</div>
        <div class="legend hm-legend">적음<i class="hm l1"></i><i class="hm l2"></i><i class="hm l3"></i><i class="hm l4"></i>많음</div></div>
      ${heatmap(h, year, td, jDay)}
      <p class="day-info small">${info}</p>
      <div class="stat3">
        <div>${pi('flame')}<b>${s.cur}일</b><span>지금 연속</span></div>
        <div>${pi('medal')}<b>${s.best}일</b><span>최장 연속</span></div>
        <div>${pi('journal')}<b>${s.active}일</b><span>공부한 날</span></div>
      </div>
    </div>
    <div class="card jcard">
      <div class="ttl">${pi('quill')}학습량</div>
      <div class="seg">${P.map(([k, l]) => `<button class="${k === jPeriod ? 'on' : ''}" data-act="jperiod" data-p="${k}">${l}</button>`).join('')}</div>
      ${b.html}
      <p class="small" style="margin:8px 0 10px;text-align:center">${b.summary}</p>
      <div class="stat4">
        <div>${pi('rune')}<b>${sum.c}</b><span>새 룬</span></div>
        <div>${pi('sword')}<b>${sum.r}</b><span>복습</span></div>
        <div>${pi('quill')}<b>${sum.m}</b><span>내 문장</span></div>
        <div>${pi('mic')}<b>${sum.s}</b><span>말하기</span></div>
      </div>
      <p class="small muted" style="margin:10px 0 0">학습량 = 새 룬 + 복습 + 내 문장. 말하기 성공은 복습 안에 들어 있어 따로 더하지 않아요.</p>
    </div>`);
}

// ───────── 설정·로그인
function settingsView() {
  const rg = regionOf(curChapter());
  const top = `<div class="topbar">${backBtn()}<div class="chip">설정</div></div>`;
  const hours = Array.from({ length: 24 }, (_, h) => h);
  const hlabel = hourLabel;
  const pi = pinfo;
  const notify = !pi ? '<div class="spin"></div>'
    : !pi.can ? `<p class="small" style="margin:0">${esc(pi.note)}</p>`
    : `<div class="row"><span class="grow small">${pi.on && st.notify.on ? `켜져 있어요. 매일 <b>${hlabel(st.notify.hour)}</b>에 할 일이 있으면 알려 드려요` : '꺼져 있어요'}</span>
        <button class="btn sm ${pi.on && st.notify.on ? 'plain' : ''}" data-act="${pi.on && st.notify.on ? 'notifyOff' : 'notifyOn'}">${pi.on && st.notify.on ? '끄기' : '켜기'}</button></div>
      <label class="field" style="margin-top:10px">알림 시간<select id="nhour" class="select">${hours.map((h) => `<option value="${h}" ${h === st.notify.hour ? 'selected' : ''}>${hlabel(h)}</option>`).join('')}</select></label>
      ${pi.on && st.notify.on ? '<button class="link" data-act="notifyTest">지금 시험 알림 보내기</button>' : ''}
      <p class="small muted" style="margin:6px 0 0">흐려진 룬이 있거나, 오늘 새 룬을 아직 안 새겼을 때만 와요.</p>`;
  return layout(rg.bg, top, `
    <div class="card"><div class="ttl">복습 알림</div>${notify}</div>
    <div class="card"><div class="ttl">하루 새 룬</div><div class="seg">${[1, 2, 3].map((n) => `<button class="${st.perDay === n ? 'on' : ''}" data-act="perday" data-n="${n}">${n}개</button>`).join('')}</div>
      <p class="small muted" style="margin:8px 0 0">1개면 100일 과정이에요. 늘리면 빨리 끝나지만 전투(복습)도 그만큼 늘어나요.</p></div>
    <div class="card"><div class="ttl">문장당 듣기 횟수</div><div class="seg">${[5, 10, 20, 30].map((n) => `<button class="${rounds() === n ? 'on' : ''}" data-act="rounds" data-n="${n}">${n}회</button>`).join('')}</div>
      <p class="small muted" style="margin:8px 0 0">예문의 ▶를 한 번 누르면 그 문장을 이 횟수만큼 이어서 들려줘요. 20번은 한 문장에 1분쯤 걸려요.</p></div>
    <div class="card"><div class="ttl">영어 속도</div><div class="seg">${[0.85, 1, 1.15].map((n) => `<button class="${Math.abs(getRate() - n) < 0.01 ? 'on' : ''}" data-act="rate" data-n="${n}">${n === 0.85 ? '느리게' : n === 1 ? '보통' : '조금 빠르게'}</button>`).join('')}</div></div>
    <div class="card"><div class="ttl">모험가</div><p class="small" style="margin:0 0 10px">${esc(me?.name ?? '')} · LV ${level().lv} · 경험치 ${st.xp} · 연속 ${st.streak}일 · 최고 콤보 ${st.bestCombo}<br>계정은 1탄 "영어 모험"과 같고, 레벨·경험치는 패턴 영어 따로예요.</p>
      <div class="btn-row"><a class="btn sm plain" href="../" style="text-decoration:none">1탄 열기</a><button class="btn sm plain" data-act="logout">로그아웃</button></div></div>`);
}
function loginView() {
  return layout('pe-bg-lake', `<img src="${art('pe-hero')}" alt="" style="height:220px;margin:10px auto -30px;position:relative;z-index:2">`, `
    <div class="card" style="display:flex;flex-direction:column;gap:12px">
      <div class="ttl" style="justify-content:center;font-size:24px;margin:0">패턴 영어</div>
      <p class="small muted" style="margin:0;text-align:center">1탄 "영어 모험"과 같은 이름·비밀번호로 들어와요.</p>
      <label class="field">이름<input id="lname" autocomplete="username"></label>
      <label class="field">비밀번호<input id="lpass" type="password" autocomplete="current-password"></label>
      <button class="btn" data-act="login" ${busy ? 'disabled' : ''}>${busy ? '들어가는 중…' : '모험 시작'}</button></div>`);
}

// ───────── 모달
function modalView() {
  if (modal === 'levelup') return `<div class="modal" data-act="closemodal"><div class="card"><img class="hero" src="${art('pe-hero-cast')}" alt=""><div class="ttl" style="justify-content:center">레벨 업!</div><div class="big-n">LV ${level().lv}</div><button class="btn" data-act="closemodal">좋아!</button></div></div>`;
  if (modal === 'learned') return `<div class="modal" data-act="closemodal"><div class="card"><img class="hero" src="${art('pe-face-happy')}" alt=""><div class="ttl" style="justify-content:center">새 룬 획득!</div><p style="margin:0"><b style="font-family:var(--en);font-size:19px">${esc(byDay(learn?.day ?? 1).p)}</b><br><span class="small muted">도감에 새싹 룬으로 들어갔어요</span></p><button class="btn" data-act="closemodal">확인</button></div></div>`;
  if (modal === 'engrave') {
    const heard = listen.heard.filter((n) => n >= rounds()).length;
    return `<div class="modal"><div class="card"><img class="hero" src="${art('pe-face-wow')}" alt=""><div class="ttl" style="justify-content:center">입으로 한 번도 안 써 봤어요</div>
      <p style="margin:0">바꿔 말하기 <b>0개</b> · ${rounds()}번 다 들은 문장 <b>${heard} / 3</b><br><span class="small muted">내 문장으로 한 번 말해 보면 훨씬 오래 기억해요. 그래도 지금 각인할까요?</span></p>
      <div class="btn-row"><button class="btn sm plain" data-act="closemodal">해 볼게요</button><button class="btn sm" data-act="engraveNow">각인하기</button></div></div></div>`;
  }
  if (modal === 'battleEnd' && battle) {
    const b = battle, won = b.results.filter((r) => r.grade === 'good').length, lost = b.results.filter((r) => r.grade !== 'good').length, xp = b.results.reduce((n, r) => n + r.xp, 0);
    return `<div class="modal"><div class="card"><img class="hero" src="${art(lost ? 'pe-face-wow' : 'pe-hero-cast')}" alt=""><div class="ttl" style="justify-content:center">전투 끝!</div>
      <p style="margin:0">물리침 <b>${won}</b> · 놓침 <b>${lost}</b><br>얻은 경험치 <b>+${xp}</b></p>
      <p class="small muted" style="margin:0">${lost ? '놓친 룬은 10분 뒤 다시 나타나요.' : '모든 룬을 지켜 냈어요!'}</p>
      <button class="btn" data-act="endbattle">${ico('castle')}마을로</button></div></div>`;
  }
  return '';
}

// ───────── 그리기
function render() {
  let body = '';
  if (screen === 'loading') body = '<div style="min-height:80vh;display:grid;place-items:center"><div class="spin"></div></div>';
  else if (screen === 'login') body = loginView();
  else if (screen === 'home') body = homeView();
  else if (screen === 'learn') body = learn ? learnView() : learnTabView();
  else if (screen === 'battle') body = battleView();
  else if (screen === 'dex') body = dexView();
  else if (screen === 'rune') body = runeView();
  else if (screen === 'boss') body = bossView();
  else if (screen === 'skip') body = skipView();
  else if (screen === 'settings') body = settingsView();
  else if (screen === 'journal') body = journalView();
  else if (screen === 'cards') body = deck ? cardsView() : dexView();
  const typedFocus = (document.activeElement as HTMLInputElement | null)?.id === 'ans';
  const typed = (document.getElementById('ans') as HTMLInputElement | null)?.value;
  const due = dueLeft();
  const tab = screen === 'battle' || screen === 'boss' ? 'battle' : screen === 'rune' || screen === 'cards' ? 'dex' : screen === 'skip' ? 'home' : screen;
  const nav = screen === 'login' || screen === 'loading' ? '' : `<nav class="nav" aria-label="메뉴"><div class="in">
      <button class="${tab === 'home' || tab === 'settings' ? 'on' : ''}" data-act="tab" data-t="home">${ico('castle')}마을</button>
      <button class="${tab === 'learn' ? 'on' : ''}" data-act="tab" data-t="learn">${ico('rune')}배우기</button>
      <button class="${tab === 'battle' ? 'on' : ''}" data-act="navbattle">${ico('sword')}전투${due ? `<span class="dot">${Math.min(due, 30)}</span>` : ''}</button>
      <button class="${tab === 'dex' ? 'on' : ''}" data-act="tab" data-t="dex">${ico('book')}도감</button>
      <button class="${tab === 'journal' ? 'on' : ''}" data-act="tab" data-t="journal">${ico('journal')}일지</button></div></nav>`;
  const keepScroll = (document.querySelector('.hm-scroll') as HTMLElement | null)?.scrollLeft;
  app.innerHTML = `<main>${body}</main>${nav}${modalView()}`;
  // 잔디: 처음엔 오늘이 보이게, 다시 그릴 땐 보던 위치 유지
  const hs = document.querySelector('.hm-scroll') as HTMLElement | null;
  if (hs) {
    const t = hs.querySelector('.today') as HTMLElement | null;
    hs.scrollLeft = keepScroll ?? (t ? t.parentElement!.offsetLeft - hs.clientWidth + 60 : hs.scrollWidth);
  }
  document.body.classList.toggle('swipe-x', screen === 'rune' || screen === 'cards'); // 가로 밀기는 앱이 받음 (세로 스크롤은 그대로)
  if (slideDir && screen === 'rune') document.querySelector('.sheet')?.classList.add(slideDir > 0 ? 'slide-r' : 'slide-l');
  slideDir = 0;
  const ans = document.getElementById('ans') as HTMLInputElement | null;
  if (ans && typed !== undefined) { ans.value = typed; if (typedFocus) ans.focus(); }
}

/** 퀘스트를 누르면 그 퀘스트를 할 수 있는 화면으로. 지금 할 수 없으면 이유를 알려 줌 */
function goQuest(id: string) {
  const due = battleQueue(runes.values(), now());
  const lock = learnLock(progress(), now());
  if (id === 'learn') {
    if (lock.ok) { leave(); startLearn(lock.day); return; }
    toast(lock.why === 'battle' ? '먼저 잊음이를 물리쳐야 새 룬이 열려요' : lock.why === 'today' ? '오늘 새 룬은 다 배웠어요. 내일 만나요!' : lock.why === 'boss' ? '보스를 먼저 물리쳐야 다음 룬이 열려요' : '모든 룬을 모았어요!');
    if (lock.why === 'battle') { leave(); startBattle(); }
    return;
  }
  if (id === 'battle') {
    if (due.length) { leave(); startBattle(); } else toast('지금은 싸울 잊음이가 없어요. 잊을 때쯤 나타나요');
    return;
  }
  if (id === 'speak') {
    // 말해서 공격은 실버(2~3단계) 룬 전투에서 나옴
    if (due.some((r) => r.stage >= 2 && r.stage <= 3)) { leave(); startBattle(); return; }
    toast([...runes.values()].some((r) => r.stage >= 2) ? '실버 룬이 흐려지면 전투에서 말해서 공격이 나와요' : '말해서 공격은 룬이 실버 등급이 되면 전투에서 나와요');
    return;
  }
  if (id === 'apply') {
    if (due.some((r) => r.stage >= 4)) { leave(); startBattle(); return; }
    toast([...runes.values()].some((r) => r.stage >= 4) ? '골드 룬이 흐려지면 전투에서 응용 주문이 나와요' : '응용 주문은 룬이 골드 등급이 되면 전투에서 나와요');
  }
}

/** 화면을 떠날 때: 소리·녹음 멈추고, 이미 푼 전투 결과는 저장 */
function leave() {
  stopListen(); cancelRecording();
  if (screen === 'battle') commitBattle();
  learn = null; battle = null; boss = null; skip = null; runePractice = null; deck = null;
}

// ───────── 스와이프: 플래시카드(끌어서 판정)·룬 상세(좌우로 이전·다음 룬)
let drag: { x: number; y: number; id: number; card: HTMLElement | null; dx: number; horiz: boolean | null } | null = null;
let dragMoved = false;
const SWIPE = 80; // 이만큼 밀면 넘김 (px)
const noSwipe = (t: HTMLElement) => !!t.closest('.hm-scroll, .tabs, input, textarea, select, .nav, .modal');
app.addEventListener('pointerdown', (e) => {
  const t = e.target as HTMLElement;
  if (e.button !== 0 || noSwipe(t) || (screen !== 'cards' && screen !== 'rune')) return;
  dragMoved = false;
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId, card: screen === 'cards' ? t.closest('.fcard') : null, dx: 0, horiz: null };
});
app.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (drag.horiz === null && Math.hypot(dx, dy) > 10) drag.horiz = Math.abs(dx) > Math.abs(dy) * 1.3;
  if (!drag.horiz) return;
  drag.dx = dx; dragMoved = true;
  if (drag.card) {
    drag.card.style.transition = 'none';
    drag.card.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
    drag.card.classList.toggle('to-yes', dx > SWIPE / 2);
    drag.card.classList.toggle('to-no', dx < -SWIPE / 2);
  }
});
const endDrag = (e: PointerEvent) => {
  if (!drag || e.pointerId !== drag.id) return;
  const { dx, card, horiz } = drag; drag = null;
  if (!horiz) return;
  setTimeout(() => { dragMoved = false; }, 50); // 끌고 난 뒤 생기는 클릭(뒤집기)은 무시
  if (screen === 'cards' && card) {
    if (Math.abs(dx) >= SWIPE) {
      card.style.transition = 'transform .18s ease-in';
      card.style.transform = `translateX(${dx > 0 ? 600 : -600}px) rotate(${dx > 0 ? 25 : -25}deg)`;
      setTimeout(() => swipeCard(dx > 0), 170);
    } else { card.style.transition = 'transform .2s'; card.style.transform = ''; card.classList.remove('to-yes', 'to-no'); }
    return;
  }
  if (screen === 'rune' && Math.abs(dx) >= SWIPE) {
    const dir = dx < 0 ? 1 : -1, next = runeSibling(runeDay, dir); // 왼쪽으로 밀면 다음 룬
    if (!next) { toast(dir > 0 ? '이 지역의 마지막 룬이에요' : '이 지역의 첫 룬이에요', 1500); return; }
    leave(); runeDay = next; slideDir = dir; screen = 'rune'; render();
  }
};
app.addEventListener('pointerup', endDrag);
app.addEventListener('pointercancel', (e) => { if (drag?.card) { drag.card.style.transform = ''; drag.card.classList.remove('to-yes', 'to-no'); } if (drag && e.pointerId === drag.id) drag = null; });

// ───────── 버튼 처리
app.addEventListener('pointerdown', () => unlockAudio(), { once: true });
app.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.target as HTMLElement).id === 'ans') (document.querySelector('[data-act="submitTyped"]') as HTMLElement | null)?.click();
  if (e.key === 'Enter' && (e.target as HTMLElement).id === 'lpass') (document.querySelector('[data-act="login"]') as HTMLElement | null)?.click();
});
app.addEventListener('change', (e) => {
  const el = e.target as HTMLSelectElement;
  if (el.id === 'nhour') { st.notify = { ...st.notify, hour: Number(el.value) }; saveState(); render(); toast(`알림 시간을 ${hourLabel(st.notify.hour)}로 바꿨어요`); }
});
app.addEventListener('click', async (e) => {
  const el = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
  if (!el) return;
  const act = el.dataset.act!;
  if (act === 'closemodal') { if (e.target === el || el.tagName === 'BUTTON') { modal = ''; render(); } return; }
  // 지금 화면의 문제 카드
  const run = screen === 'battle' ? battle?.run : screen === 'boss' ? boss?.runs[boss.i] : screen === 'skip' ? skip?.runs[skip.i] : screen === 'rune' ? runePractice
    : screen === 'learn' && learn ? learnRun(el.closest('[data-run]')?.getAttribute('data-run') ?? '') : null;
  if (run && handleQuestion(run, act, el)) return;
  switch (act) {
    case 'tab': leave(); screen = el.dataset.t as Screen; if (screen === 'dex') { dexChapter = 0; dexMine = false; } render(); window.scrollTo(0, 0);
      if (screen === 'settings') { pinfo = null; pushInfo().then((x) => { pinfo = x; render(); }).catch(() => {}); }
      break;
    case 'home': leave(); screen = 'home'; render(); window.scrollTo(0, 0); break;
    case 'navbattle': if (screen === 'battle' || screen === 'boss') break; leave(); if (dueLeft()) startBattle(); else { screen = 'home'; render(); toast('지금은 싸울 잊음이가 없어요. 잊을 때쯤 나타나요'); } break;
    case 'learn': {
      const lock = learnLock(progress(), now());
      if (lock.ok) { if (!st.seenIntro) { st.seenIntro = true; saveState(); } startLearn(lock.day); } else { screen = 'learn'; learn = null; render(); }
      break;
    }
    case 'engrave': engrave(); break;
    case 'learnmode': learnMode = el.dataset.m === 'real' ? 'real' : 'day'; render(); window.scrollTo(0, 0); break;
    case 'realtab': leave(); learnMode = 'real'; screen = 'learn'; render(); window.scrollTo(0, 0); break;
    case 'lstep': learnStep(Number(el.dataset.n) as 0 | 1 | 2); break;
    case 'skipswap': if (learn) { const w = learn.swaps[0]; w.typed = '(건너뜀)'; w.done = true; w.grade = null; render(); } break;
    case 'mymine': leave(); screen = 'dex'; dexMine = true; render(); window.scrollTo(0, 0); break;
    case 'dexmine': dexMine = true; render(); break;
    case 'showen': shownEn.add(el.dataset.k ?? ''); render(); break;
    case 'hideen': if (!showAllEn) { shownEn.delete(el.dataset.k ?? ''); render(); } break;
    case 'allen': showAllEn = !showAllEn; shownEn.clear(); try { localStorage.setItem('pe-show-en', showAllEn ? '1' : '0'); } catch { /* 저장 못 해도 됨 */ } render(); break;
    case 'jday': jDay = jDay === el.dataset.k ? '' : el.dataset.k ?? ''; render(); break;
    case 'jyear': jYear = Number(el.dataset.y); jDay = ''; render(); break;
    case 'jperiod': jPeriod = (el.dataset.p as Period) ?? 'week'; render(); break;
    case 'delmine': {
      const id = Number(el.dataset.id);
      if (!confirm('이 문장을 문장집에서 지울까요?')) break;
      papi.delSentence(id).then(() => { setMineList(mine.filter((x) => x.id !== id)); render(); }).catch((err) => toast(errMsg(err)));
      break;
    }
    case 'saymine': { const m = mine.find((x) => x.id === Number(el.dataset.id)); if (m) say(m.en); break; }
    case 'learnextra': leave(); startLearn(Number(el.dataset.d)); break;
    case 'engraveNow': modal = 'engrave'; engrave(); break;
    case 'quest': goQuest(el.dataset.q ?? ''); break;
    case 'sentence': {
      const p = byDay(screen === 'rune' ? runeDay : learn?.day ?? runeDay);
      toggleSentence(Number(el.dataset.i), p.ex[Number(el.dataset.i)].en);
      break;
    }
    case 'battle': if (!st.seenIntro) { st.seenIntro = true; saveState(); } leave(); startBattle(); break;
    case 'bnext': nextBattle(); break;
    case 'endbattle': modal = ''; battle = null; screen = 'home'; claimQuests(); render(); break;
    case 'boss': leave(); startBoss(Number(el.dataset.c)); break;
    case 'bossnext': bossNext(); break;
    case 'skip': leave(); startSkip(Number(el.dataset.c)); break;
    case 'skipnext': skipNext(); break;
    case 'skipstop': if (skip) { skip.runs = skip.runs.slice(0, skip.i); skip.i = Math.max(0, skip.runs.length - 1); skipNext(); } break;
    case 'dexch': dexChapter = Number(el.dataset.c); dexMine = false; render(); break;
    case 'open': leave(); runeDay = Number(el.dataset.d); slideDir = Number(el.dataset.dir ?? 0); screen = 'rune'; render(); if (!slideDir) window.scrollTo(0, 0); break;
    case 'cards': leave(); startCards((el.dataset.days ?? '').split(',').map(Number).filter((d) => runes.has(d))); break;
    case 'flip': if (deck && !dragMoved) { deck.flipped = !deck.flipped; slideDir = 0; render(); } break;
    case 'fcyes': swipeCard(true); break;
    case 'fcno': swipeCard(false); break;
    case 'fcplay': if (deck) say(byDay(deck.days[deck.i]).ex[0].en); break;
    case 'practice': {
      const p = byDay(runeDay), i = Math.floor(rnd() * 3);
      runePractice = newRun({ kind: 'speak', day: p.day, ex: i, en: p.ex[i].en, ko: p.ex[i].ko });
      onFinish = () => {};
      render(); break;
    }
    case 'perday': st.perDay = Number(el.dataset.n); saveState(); render(); break;
    case 'rounds': st.listenRounds = Number(el.dataset.n); saveState(); render(); break;
    case 'notifyOn':
      try { await pushOn(); st.notify = { ...st.notify, on: true }; saveState(); toast(`매일 ${hourLabel(st.notify.hour)}에 알려 드릴게요`); } catch (err) { toast(errMsg(err)); }
      pinfo = await pushInfo().catch(() => pinfo); render(); break;
    case 'notifyOff':
      await pushOff().catch(() => {}); st.notify = { ...st.notify, on: false }; saveState();
      pinfo = await pushInfo().catch(() => pinfo); render(); break;
    case 'notifyTest':
      try { const r = await papi.pushTest(); toast(r.sent ? '시험 알림을 보냈어요. 잠시 뒤 도착해요' : '이 기기의 알림 등록이 없어요. 끄고 다시 켜 주세요'); } catch (err) { toast(errMsg(err)); }
      break;
    case 'rate': setRate(Number(el.dataset.n)); render(); break;
    case 'logout': api.logout().catch(() => {}); setToken(''); me = null; screen = 'login'; render(); break;
    case 'login': {
      const name = (document.getElementById('lname') as HTMLInputElement).value.trim();
      const pass = (document.getElementById('lpass') as HTMLInputElement).value;
      if (!name || !pass) { toast('이름과 비밀번호를 입력해 주세요'); return; }
      busy = 'login'; render();
      try { const r = await api.login(name, pass); setToken(r.token); await boot(); } catch (err) { toast(errMsg(err)); screen = 'login'; } finally { busy = ''; render(); }
      break;
    }
  }
});

// ───────── 시작
async function boot() {
  if (!hasToken()) { screen = 'login'; render(); return; }
  screen = 'loading'; render();
  try {
    const data = await papi.load();
    me = data.user;
    runes = new Map(data.progress.filter((r) => hasDay(r.day)).map((r) => [r.day, r])); // 교재에서 빠진 룬은 무시
    setMineList((data.sentences ?? []).filter((x) => hasDay(x.day)));
    st = { ...st, ...(data.state ?? {}) };
    if (!st.today || st.today.date !== kstDay()) st.today = emptyToday(kstDay());
    st.notify = Object.assign({ on: false, hour: 21 }, st.notify); // 예전 상태에 알림 칸이 없을 때
    screen = 'home';
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) { screen = 'login'; } else { toast(errMsg(e)); screen = 'login'; }
  }
  render();
}
setOnLoggedOut(() => { me = null; screen = 'login'; render(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && screen === 'home') render(); });
boot();
