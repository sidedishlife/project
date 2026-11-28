// 패턴 영어: 100개 패턴을 룬으로 모으고, 잊음이(망각)와 싸우며 장기 기억으로 만드는 게임
// 화면: 마을 / 배우기(룬 각인) / 전투(복습) / 도감, 그 밖에 룬 상세·보스전·실력 테스트·설정
import './style.css';
import { api, hasToken, setToken, ApiError } from '../../src/api';
import { unlockAudio, playTimes, stopAudio, prefetchVoice, getRate, setRate } from '../../src/audio';
import { recordingSupported, startRecording, stopAndTranscribe, cancelRecording } from '../../src/recorder';
import { compare, hintOf, type SpeakResult } from '../../src/speak';
import { levelOf } from '../../src/game';
import { CHAPTERS, byDay, chapterOf, regionOf, markPattern, REGIONS, TOTAL } from './content';
import {
  tierOf, ALL_TIERS, monsterOf, monsterName, reviewQuestion, learnQuiz, bossQuiz, makeOrder, orderCorrect, speakGrade, applyGrade,
  battleQueue, dueRunes, learnLock, bossReady, chapterStart, currentChapter, nextDay, QUESTS, XP, emptyToday, QUESTION_LABEL, BOSS_PASS,
  type Rune, type Question, type Grade, type Today,
} from './rules';
import { papi, setOnLoggedOut, type Task, type Check } from './papi';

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
};
const ico = (n: string) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;
const gem = (color: string) => `<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M18 8h24l12 14-24 32L6 22z" fill="${color}" stroke="#3a2540" stroke-width="4" stroke-linejoin="round"/><path d="M6 22h48M18 8l12 46 12-46" fill="none" stroke="#3a2540" stroke-width="2.5" opacity=".5"/><path d="M14 20l6-8" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>`;
const starsOf = (stage: number) => { const n = tierOf(stage).stars; return `<span class="stars">${'★'.repeat(n)}</span><span class="stars dim">${'★'.repeat(6 - n)}</span>`; };

// ───────── 상태
interface PState { today: Today; bossCleared: number[]; perDay: number; recentTasks: Record<string, string[]>; bestCombo: number; applied: number; seenIntro?: boolean }
let me: { name: string } | null = null;
let runes = new Map<number, Rune>();
let st: PState = { today: emptyToday(kstDay()), bossCleared: [], perDay: 1, recentTasks: {}, bestCombo: 0, applied: 0 };
let stats: { xp: number; streak: number; last_study_day: string | null } = { xp: 0, streak: 0, last_study_day: null };

type Screen = 'loading' | 'login' | 'home' | 'learn' | 'battle' | 'dex' | 'rune' | 'boss' | 'skip' | 'settings';
let screen: Screen = 'loading';
let busy = '';
let modal = '';
let dexChapter = 0;
let runeDay = 0;

const today = (): Today => (st.today.date === kstDay() ? st.today : (st.today = emptyToday(kstDay())));
const level = () => levelOf(stats.xp);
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
  saveTimer = window.setTimeout(() => { papi.saveState(st).catch(() => {}); }, 600);
}
/** 경험치 주기 (1탄과 같은 모험가 레벨). 하루 첫 공부면 연속 공부 보너스 */
function gain(xp: number) {
  const before = level().lv;
  const t = kstDay(), y = kstDay(now() - 86400_000);
  let streak = stats.streak;
  if (stats.last_study_day !== t) {
    streak = stats.last_study_day === y ? stats.streak + 1 : 1;
    xp += Math.min(streak * XP.streakPerDay, XP.streakMax);
  }
  stats = { xp: stats.xp + xp, streak, last_study_day: t };
  api.saveStats({ xp: stats.xp, streak, last_study_day: t }).catch(() => {});
  claimQuests();
  if (level().lv > before) modal = 'levelup';
}
function claimQuests() {
  const d = today();
  for (const q of QUESTS) {
    if (d.claimed.includes(q.id) || q.progress(d, dueLeft()) < q.goal) continue;
    d.claimed.push(q.id);
    stats.xp += q.xp;
    toast(`퀘스트 완료! ${q.label} +${q.xp} XP`);
  }
  api.saveStats({ xp: stats.xp, streak: stats.streak, last_study_day: stats.last_study_day ?? undefined } as any).catch(() => {});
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
}
const newRun = (q: Question): Run => ({ q, done: false, grade: null, chosen: -1, picked: [], typed: '', typing: false, recording: false, spoken: null, tries: 0, hint: false, task: null, check: null, loading: '', playing: false });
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
  setTimeout(() => document.querySelector('.page .btn.block:last-of-type, .result')?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 90);
}
async function loadTask(r: Run) {
  const p = byDay(r.q.day);
  r.loading = '잊음이가 문제를 내는 중…'; render();
  try {
    const avoid = st.recentTasks[p.day] ?? [];
    r.task = await papi.task({ pattern: p.p, meaning: p.m, tip: p.tip, examples: p.ex.map((e) => e.en), avoid });
    st.recentTasks[p.day] = [r.task.ko, ...avoid].slice(0, 4);
    saveState();
  } catch (e) {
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
  const word = r.grade === 'good' ? '정답! 잊음이를 물리쳤어요' : r.grade === 'hard' ? '아슬아슬! 조금만 더' : '아쉬워요, 룬을 빼앗겼어요';
  let body = '';
  if ('en' in q && q.kind !== 'listen') body = `<div class="fix">${markPattern(q.en, byDay(q.day).p, esc)}</div>`;
  if (q.kind === 'listen') body = `<div class="fix">${esc(q.en)}</div><div class="small">${esc(q.choices[q.answer])}</div>`;
  if (q.kind === 'apply' && r.check && r.task) {
    body = `<div class="judge"><span class="${r.check.patternOk ? '' : 'no'}">패턴 ${r.check.patternOk ? '✓' : '✗'}</span><span class="${r.check.grammar_ok ? '' : 'no'}">문법 ${r.check.grammar_ok ? '✓' : '✗'}</span><span class="${r.check.meaning_ok ? '' : 'no'}">뜻 ${r.check.meaning_ok ? '✓' : '✗'}</span></div>
      <div class="small" style="margin-top:6px">내 답: ${esc(r.typed)}</div>
      <div class="fix">${markPattern(r.check.corrected, byDay(q.day).p, esc)}</div>
      <div class="small">${esc(r.check.comment_ko)}</div>`;
  }
  const playText = q.kind === 'apply' ? (r.check?.corrected ?? '') : 'en' in q ? q.en : '';
  return `<div class="result ${r.grade}"><div class="big">${word}</div>${body}</div>
    <div class="row">${playText ? `<button class="btn sm cream" data-act="replay">${ico('play')}다시 듣기</button>` : ''}
    ${q.kind === 'apply' && r.grade !== 'good' ? `<button class="btn sm lav" data-act="objection">제 답도 맞아요</button>` : ''}</div>`;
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
  // 말하기 / 응용
  const isApply = q.kind === 'apply';
  const ko = isApply ? r.task?.ko ?? '' : q.ko;
  const hint = !isApply && r.hint ? `<div class="en muted">${esc(hintOf(q.en))}</div>` : '';
  const tried = r.spoken && !r.done ? `<div class="heard">${heardHtml(r.spoken)}</div><div class="muted small" style="text-align:center">${r.spoken.score}점 · 들린 말: ${esc(r.spoken.heard)}<br>한 번 더 말해 보세요</div>` : '';
  const input = r.typing
    ? `<input class="answer" id="ans" autocomplete="off" autocapitalize="sentences" spellcheck="false" placeholder="영어로 입력" value="${esc(r.typed)}">
       <button class="btn" data-act="submitTyped">${ico('bolt')}룬 발사</button>`
    : `<button class="mic ${r.recording ? 'rec' : ''}" data-act="mic" aria-label="${r.recording ? '말하기 끝' : '말하기 시작'}">${ico(r.recording ? 'stop' : 'mic')}</button>
       <div class="muted small" style="text-align:center">${r.recording ? '다 말했으면 한 번 더 누르세요' : '누르고 영어로 말하세요'}</div>`;
  return `<div class="qcard">${ty}
    <div class="rn">${esc(p.p)}</div>
    <div class="ko">"${esc(ko)}"</div>
    ${hint}
    ${r.done ? '' : `${tried}${input}
      <div class="row" style="justify-content:center">
        <button class="btn sm cream" data-act="typing">${ico(r.typing ? 'mic' : 'keyboard')}${r.typing ? '말로 하기' : '타자로'}</button>
        ${!isApply && !r.hint ? `<button class="btn sm cream" data-act="hint">${ico('bulb')}힌트</button>` : ''}
        ${!isApply ? '' : `<button class="btn sm cream" data-act="giveup">모르겠어요</button>`}
      </div>`}
    ${resultBox(r)}</div>`;
}

/** 문제 카드 안의 버튼 처리 */
function handleQuestion(r: Run, act: string, el: HTMLElement): boolean {
  const q = r.q;
  const i = Number(el.dataset.i);
  switch (act) {
    case 'replay': {
      const t = q.kind === 'apply' ? r.check?.corrected ?? '' : 'en' in q ? q.en : '';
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
    case 'giveup':
      if (q.kind === 'apply' && r.task) { r.check = { grammar_ok: false, meaning_ok: false, corrected: r.task.sample_en, comment_ko: '이렇게 말하면 돼요. 다음엔 꼭 맞혀 봐요!', patternOk: false }; r.typed = '(모름)'; finish(r, 'again'); }
      return true;
    case 'objection':
      // AI 채점이 틀렸다고 느낄 때: 바로 정답 처리
      if (r.grade !== 'good') { r.grade = 'good'; today().applied++; st.applied++; onFinish(r); toast('정답으로 바꿨어요'); render(); }
      return true;
  }
  return false;
}

// ───────── 새 룬 각인
interface LearnSt { day: number; step: number; heard: number[]; speak: Run | null; quiz: Run[]; qi: number; saved: boolean }
let learn: LearnSt | null = null;
function startLearn(day: number) {
  learn = { day, step: 0, heard: [0, 0, 0], speak: null, quiz: [], qi: 0, saved: false };
  byDay(day).ex.forEach((e) => prefetchVoice(e.en));
  screen = 'learn'; render();
}
async function finishLearn() {
  if (!learn || learn.saved) return;
  learn.saved = true;
  try {
    const rune = await papi.learn(learn.day);
    runes.set(rune.day, rune);
    today().learned++;
    gain(XP.learn);
    modal = modal || 'learned';
  } catch (e) { learn.saved = false; toast(errMsg(e)); }
  render();
}
function learnView() {
  if (!learn) return homeView();
  const p = byDay(learn.day), L = learn;
  const steps = `<div class="steps">${[0, 1, 2, 3, 4].map((s) => `<i class="${s <= L.step ? 'on' : ''}"></i>`).join('')}</div>`;
  const head = `<div class="bar3"><button class="back" data-act="home" aria-label="마을로">${ico('back')}</button><span class="ptitle">룬 각인</span>${steps}</div>`;
  const tablet = `<div class="tablet"><div class="d">DAY ${p.day} · ${esc(regionOf(p.chapter).name)}</div><div class="p">${esc(p.p)}</div><div class="m">${esc(p.m)}</div>${L.step === 0 ? `<div class="tip">${ico('bulb')} ${esc(p.tip)}</div>` : ''}</div>`;
  if (L.step === 0) {
    return `${head}${tablet}
      <div class="panel dialog"><span class="who2">${esc(regionOf(p.chapter).npcName)}</span><span class="face"><img src="${art(regionOf(p.chapter).npc)}" alt=""></span>
      <p>오늘의 룬이야. 빈칸(~)에 단어를 바꿔 끼우면 수많은 주문이 돼. 먼저 주문 3개를 들어 보자!</p></div>
      <button class="btn block" data-act="lnext">${ico('play')}주문 들으러 가기</button>`;
  }
  if (L.step === 1) {
    const all = L.heard.every((h) => h >= 3);
    const list = p.ex.map((e, i) => {
      const locked = i > 0 && L.heard[i - 1] < 1;
      return `<div class="spell ${locked ? 'locked' : ''}"><button class="play" data-act="lplay" data-i="${i}" ${locked ? 'disabled' : ''} aria-label="듣기">${ico(locked ? 'lock' : 'play')}</button>
        <div class="grow"><div class="en">${markPattern(e.en, p.p, esc)}</div><div class="ko">${esc(e.ko)} · ${e.scene === 'W' ? '직장' : '생활'}</div></div><span class="cnt">${Math.min(3, L.heard[i])}/3</span></div>`;
    }).join('');
    return `${head}${tablet}${list}
      <div class="muted small" style="text-align:center;color:var(--cream)">▶를 누르면 3번 연속으로 들려줘요. 들으면서 따라 말해 보세요</div>
      <button class="btn block ${all ? 'mint' : 'cream'}" data-act="lnext" ${L.heard.every((h) => h >= 1) ? '' : 'disabled'}>${ico('mic')}따라 말하기</button>`;
  }
  if (L.step === 2 && L.speak) {
    return `${head}${questionCard(L.speak, '따라 말하기')}
      ${L.speak.done ? `<button class="btn block" data-act="lnext">시험 보러 가기</button>` : `<button class="link" data-act="lnext">이번엔 건너뛰기</button>`}`;
  }
  if (L.step === 3) {
    const run = L.quiz[L.qi];
    return `${head}<div class="muted small" style="text-align:center;color:var(--cream)">시험 ${L.qi + 1} / ${L.quiz.length}</div>${questionCard(run)}
      ${run.done ? `<button class="btn block" data-act="lnext">${L.qi + 1 < L.quiz.length ? '다음 문제' : '룬 각인하기'}</button>` : ''}`;
  }
  const good = L.quiz.filter((r) => r.grade === 'good').length;
  return `${head}<div class="panel" style="text-align:center"><img src="${art('pe-hero-cast')}" alt="" style="height:190px;margin:0 auto"><div class="ttl" style="justify-content:center">룬 각인 완료!</div>
    <p>시험 ${good} / ${L.quiz.length} · 10분 뒤 첫 전투에서 다시 만나요.<br>잊을 때쯤 잊음이가 이 룬을 노리러 와요.</p></div>
    <button class="btn block" data-act="home">${ico('castle')}마을로</button>`;
}
function learnAct(act: string, el: HTMLElement) {
  if (!learn) return;
  const L = learn, p = byDay(L.day);
  if (act === 'lplay') {
    const i = Number(el.dataset.i);
    unlockAudio();
    playTimes(p.ex[i].en, 3, () => { L.heard[i]++; render(); }).catch((e) => { if (!/Abort/.test(errMsg(e))) toast(errMsg(e)); });
    return;
  }
  if (act !== 'lnext') return;
  stopAudio();
  if (L.step === 0) L.step = 1;
  else if (L.step === 1) {
    L.step = 2;
    const ex = p.ex[0];
    L.speak = newRun({ kind: 'speak', day: L.day, ex: 0, en: ex.en, ko: ex.ko });
    onFinish = () => {};
  } else if (L.step === 2) {
    L.step = 3; L.quiz = learnQuiz(L.day, rnd).map(newRun); L.qi = 0;
    onFinish = () => {};
    if (L.quiz[0].q.kind === 'listen') say(L.quiz[0].q.en);
  } else if (L.step === 3) {
    if (L.qi + 1 < L.quiz.length) { L.qi++; const q = L.quiz[L.qi].q; if (q.kind === 'listen') say(q.en); }
    else { L.step = 4; finishLearn(); }
  }
  render();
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
  screen = 'battle'; render();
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
    setTimeout(() => document.querySelector('[data-act=bnext]')?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 80);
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
  render();
}
function battleView() {
  if (!battle) return homeView();
  const b = battle, rune = b.queue[b.i], stage = rune.stage;
  const left = b.queue.length - b.i;
  const hpPct = b.run.done ? (b.run.grade === 'good' ? 0 : b.run.grade === 'hard' ? 45 : 100) : 100;
  return `<div class="bar3"><button class="back" data-act="home" aria-label="마을로">${ico('back')}</button><span class="ptitle">잊음이 전투 ${b.i + 1}/${b.queue.length}</span><span class="pill">${ico('sword')}${left}</span></div>
    <div class="enemy"><div class="nm"><span class="tag" style="background:${tierOf(stage).color}">${tierOf(stage).name}</span> ${monsterName(stage)} · DAY ${rune.day}</div><div class="hp"><i style="width:${hpPct}%"></i></div></div>
    <div class="arena"><img class="mon ${b.hit}" src="${art(monsterOf(stage))}" alt="${monsterName(stage)}">
      ${b.combo >= 2 ? `<div class="pop combo">x${b.combo}<small>COMBO</small></div>` : ''}
      ${b.run.done && b.dmg ? `<div class="pop dmg">+${b.dmg}<small>XP</small></div>` : ''}</div>
    ${questionCard(b.run)}
    ${b.run.done ? `<button class="btn block" data-act="bnext">${b.i + 1 < b.queue.length ? `${ico('sword')}다음 잊음이` : '전투 끝내기'}</button>` : ''}`;
}

// ───────── 보스전
interface BossSt { chapter: number; runs: Run[]; i: number; good: number; done: boolean }
let boss: BossSt | null = null;
function startBoss(chapter: number) {
  boss = { chapter, runs: bossQuiz(chapter, rnd).map(newRun), i: 0, good: 0, done: false };
  onFinish = (r) => { if (r.grade === 'good') boss!.good++; };
  const q = boss.runs[0].q; if (q.kind === 'listen') say(q.en);
  screen = 'boss'; render();
}
function bossView() {
  if (!boss) return homeView();
  const B = boss, rg = regionOf(B.chapter);
  if (B.done) {
    const win = B.good >= BOSS_PASS;
    return `<div class="panel" style="text-align:center;margin-top:40px"><img src="${art(win ? 'pe-hero-cast' : 'pe-face-sad')}" alt="" style="height:180px;margin:0 auto">
      <div class="ttl" style="justify-content:center">${win ? '보스 처치!' : '아쉽게 졌어요'}</div>
      <div class="big-n">${B.good} / ${B.runs.length}</div>
      <p>${win ? `칭호 <b>${esc(rg.title)}</b> 획득! ${B.chapter < 8 ? `<br>${esc(regionOf(B.chapter + 1).name)}(으)로 가는 길이 열렸어요.` : '<br>룬 대륙의 모든 보스를 물리쳤어요!'}` : `${BOSS_PASS}개 이상 맞혀야 이겨요. 도감에서 헷갈린 룬을 다시 보고 도전해요.`}</p></div>
      <button class="btn block" data-act="home">${ico('castle')}마을로</button>`;
  }
  const run = B.runs[B.i];
  return `<div class="bar3"><button class="back" data-act="home" aria-label="그만하기">${ico('back')}</button><span class="ptitle">${esc(rg.name)} 보스전</span><span class="pill">${B.i + 1}/${B.runs.length}</span></div>
    <div class="enemy"><div class="nm">${ico('crown')} 망각의 왕 · ${esc(rg.name)}</div><div class="hp"><i style="width:${100 - (B.good / BOSS_PASS) * 100}%"></i></div></div>
    <div class="arena"><img class="mon ${run.done && run.grade === 'good' ? 'hit' : ''}" src="${art('pe-mon-3')}" alt="보스" style="height:190px"></div>
    ${questionCard(run)}
    ${run.done ? `<button class="btn block" data-act="bossnext">${B.i + 1 < B.runs.length ? '다음 공격' : '결과 보기'}</button>` : ''}`;
}
function bossNext() {
  if (!boss) return;
  if (boss.i + 1 < boss.runs.length) { boss.i++; const q = boss.runs[boss.i].q; if (q.kind === 'listen') say(q.en); render(); return; }
  boss.done = true;
  if (boss.good >= BOSS_PASS && !st.bossCleared.includes(boss.chapter)) {
    st.bossCleared = [...st.bossCleared, boss.chapter].sort((a, b) => a - b);
    saveState();
    gain(XP.boss);
  }
  render();
}

// ───────── 실력 테스트 (새 지역 입구): 패턴마다 순서 맞추기 1문제, 맞힌 패턴은 실버에서 시작
interface SkipSt { chapter: number; runs: Run[]; i: number; done: boolean; saved: number }
let skip: SkipSt | null = null;
function startSkip(chapter: number) {
  const days = CHAPTERS[chapter - 1].days.filter((d) => !runes.has(d));
  skip = { chapter, runs: days.map((d) => newRun(makeOrder(d, Math.floor(rnd() * 3), rnd))), i: 0, done: false, saved: 0 };
  onFinish = () => {};
  screen = 'skip'; render();
}
async function skipNext() {
  if (!skip) return;
  if (skip.i + 1 < skip.runs.length) { skip.i++; render(); return; }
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
  if (S.done) {
    return `<div class="panel" style="text-align:center;margin-top:30px"><img src="${art('pe-face-wow')}" alt="" style="height:150px;margin:0 auto">
      <div class="ttl" style="justify-content:center">실력 테스트 끝</div><div class="big-n">${S.saved} / ${S.runs.length}</div>
      <p>맞힌 ${S.saved}개는 <b>실버 룬</b>으로 바로 도감에 들어갔어요. 3일 뒤 전투에서 정말 아는지 확인해요.<br>틀린 패턴은 하루에 하나씩 차근차근 배워요.</p></div>
      <button class="btn block" data-act="home">${ico('castle')}마을로</button>`;
  }
  const run = S.runs[S.i];
  return `<div class="bar3"><button class="back" data-act="home" aria-label="그만하기">${ico('back')}</button><span class="ptitle">${esc(rg.name)} 실력 테스트</span><span class="pill">${S.i + 1}/${S.runs.length}</span></div>
    <div class="panel tight small">이미 아는 패턴은 건너뛰어요. 맞힌 패턴은 실버에서 시작, 틀린 패턴은 하나씩 배워요. 아무 때나 그만둬도 돼요.</div>
    ${questionCard(run, `DAY ${run.q.day} · ${byDay(run.q.day).p}`)}
    ${run.done ? `<button class="btn block" data-act="skipnext">${S.i + 1 < S.runs.length ? '다음' : '결과 보기'}</button>` : ''}
    ${S.i > 0 && !run.done ? `<button class="link" data-act="skipstop">여기까지 하고 결과 보기</button>` : ''}`;
}

// ───────── 마을 (홈)
function npcLine(): string {
  const lock = learnLock(progress(), now());
  const due = dueLeft();
  const ready = bossReady(progress());
  if (!st.seenIntro) return '어서 와, 견습 룬술사! 이 대륙의 패턴 하나하나가 룬이야. 하루에 하나씩 새기고, 잊을 때쯤 찾아오는 잊음이들에게서 지켜 내자!';
  if (due) return `흐려진 룬 <b>${due}개</b>를 잊음이들이 노리고 있어! 먼저 구해 줘.`;
  if (ready) return `${esc(regionOf(ready).name)}의 룬을 모두 모았구나. <b>보스</b>가 나타났어!`;
  if (lock.ok) return `오늘의 새 룬은 <b>DAY ${lock.day}</b> "${esc(byDay(lock.day).p)}" 이야. 새겨 볼까?`;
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
    return `<div class="quest ${done ? 'done' : ''}">${ico(q.id === 'battle' ? 'sword' : q.id === 'learn' ? 'rune' : q.id === 'speak' ? 'mic' : 'scroll')}<span class="q">${esc(q.label)}</span><em>${done ? '완료' : `${n}/${q.goal}`}</em></div>`;
  }).join('');
  const startCh = chapterStart(runes);
  let main = '';
  if (due) main = `<button class="btn block pink" data-act="battle">${ico('sword')}전투 시작<span class="n">${Math.min(due, 30)}</span></button>`;
  else if (ready) main = `<button class="btn block lav" data-act="boss" data-c="${ready}">${ico('crown')}${esc(regionOf(ready).name)} 보스 도전</button>`;
  else if (lock.ok) main = `<button class="btn block" data-act="learn">${ico('rune')}새 룬 각인 · DAY ${lock.day}</button>`;
  else main = `<button class="btn block cream" data-act="tab" data-t="dex">${ico('book')}도감에서 룬 다시 듣기</button>`;
  const skipBtn = startCh && lock.ok && startCh > 1 ? `<button class="btn block cream sm" data-act="skip" data-c="${startCh}">${ico('bolt')}이 지역 실력 테스트 (아는 패턴 건너뛰기)</button>` : '';
  return `<div class="hud">
      <div class="ava"><img src="${art('pe-face-happy')}" alt=""></div><span class="lv">LV ${lv.lv}</span>
      <div class="who"><div class="nm outline">${esc(me?.name ?? '룬술사')}</div><div class="tt">${esc(titleOf())}</div><div class="xp"><i style="width:${Math.round((lv.cur / lv.need) * 100)}%"></i></div></div>
      <span class="pill" style="color:#e8692f">${ico('flame')}${stats.streak}</span>
      <button class="back" data-act="tab" data-t="settings" aria-label="설정">${ico('gear')}</button>
    </div>
    <div class="banner"><span class="rg outline">${esc(rg.name)}</span><span class="pill">${ico('rune')}${got}/${CHAPTERS[ch - 1].days.length}</span></div>
    <div style="flex:1;min-height:60px"></div>
    <div class="panel dialog"><span class="who2">${esc(rg.npcName)}</span><span class="face"><img src="${art(rg.npc)}" alt=""></span><p>${npcLine()}</p></div>
    <div class="panel tight"><div class="ttl">${ico('scroll')}오늘의 퀘스트</div>${quests}</div>
    ${main}${skipBtn}`;
}

// ───────── 배우기 탭 (오늘의 룬)
function learnTabView() {
  const lock = learnLock(progress(), now());
  const day = lock.day || nextDay(runes);
  const head = `<div class="bar3"><span class="ptitle">룬 각인</span><span class="pill">${runes.size}/${TOTAL}</span></div>`;
  if (!day) return `${head}<div class="panel">100개의 룬을 모두 모았어요! 도감과 전투로 기억을 지켜 주세요.</div>`;
  const p = byDay(day);
  const why = lock.ok ? '' : lock.why === 'battle' ? `먼저 잊음이 ${dueLeft()}마리를 물리쳐야 새 룬을 새길 수 있어요.` : lock.why === 'today' ? `오늘 몫(${st.perDay}개)을 다 배웠어요. 내일 만나요! (설정에서 하루 개수를 바꿀 수 있어요)` : lock.why === 'boss' ? `${esc(regionOf(lock.chapter!).name)} 보스를 먼저 물리쳐야 해요.` : '';
  const btn = lock.ok ? `<button class="btn block" data-act="learn">${ico('rune')}각인 시작</button>`
    : lock.why === 'battle' ? `<button class="btn block pink" data-act="battle">${ico('sword')}전투하러 가기</button>`
    : lock.why === 'boss' && bossReady(progress()) ? `<button class="btn block lav" data-act="boss" data-c="${bossReady(progress())}">${ico('crown')}보스 도전</button>` : '';
  const todayList = [...runes.values()].filter((r) => kstDay(r.learned_at) === kstDay()).map((r) => `<div class="spell"><button class="play" data-act="open" data-d="${r.day}" aria-label="열기">${ico('rune')}</button><div class="grow"><div class="en">${esc(byDay(r.day).p)}</div><div class="ko">${esc(byDay(r.day).m)}</div></div></div>`).join('');
  return `${head}<div class="tablet"><div class="d">${lock.ok ? '오늘의 룬' : '다음 룬'} · DAY ${p.day}</div><div class="p">${esc(p.p)}</div><div class="m">${esc(p.m)}</div></div>
    ${why ? `<div class="panel tight">${why}</div>` : ''}${btn}
    ${todayList ? `<div class="ttl outline" style="margin-top:6px">오늘 새긴 룬</div>${todayList}` : ''}`;
}

// ───────── 도감
function dexView() {
  const ch = dexChapter || curChapter();
  const c = CHAPTERS[ch - 1], rg = regionOf(ch);
  const t = now(), nd = nextDay(runes);
  const slots = c.days.map((d) => {
    const r = runes.get(d);
    if (!r) return `<button class="slot ${d === nd ? 'next' : 'lock'}" data-act="open" data-d="${d}"><span class="dn">${d}</span>${d === nd ? `${gem('#ffffff')}<span class="tn">다음</span>` : '<b>?</b>'}</button>`;
    const tr = tierOf(r.stage);
    return `<button class="slot ${r.due <= t ? 'fade' : ''}" data-act="open" data-d="${d}"><span class="dn">${d}</span>${gem(tr.color)}<span class="tn">${tr.name}</span></button>`;
  }).join('');
  const counts = ALL_TIERS.map((tr) => ({ tr, n: [...runes.values()].filter((r) => tierOf(r.stage).key === tr.key).length }));
  return `<div class="bar3"><span class="ptitle">룬 도감</span><span class="pill">${runes.size}/${TOTAL}</span></div>
    <div class="tabs">${REGIONS.map((r) => `<button class="${r.no === ch ? 'on' : ''}" data-act="dexch" data-c="${r.no}">${r.no} ${esc(r.name)}</button>`).join('')}</div>
    <div class="panel"><div class="ttl" style="margin:0">${esc(rg.name)}</div>
      <div class="small muted" style="margin:0 0 8px">CHAPTER ${ch} · ${esc(c.title)} · DAY ${c.days[0]}–${c.days[c.days.length - 1]}</div>
      <div class="slots">${slots}</div>
      ${st.bossCleared.includes(ch) ? `<div class="small" style="margin-top:8px">${ico('crown')} 보스 처치 · 칭호 ${esc(rg.title)}</div>` : ''}</div>
    <div class="panel tight"><div class="legend">${counts.map(({ tr, n }) => `<span><i style="--c:${tr.color}"></i>${tr.name} ${n}</span>`).join('')}<span>· <b style="color:var(--pink)">!</b> 흐려진 룬</span></div></div>`;
}

// ───────── 룬 상세
let runePractice: Run | null = null;
function runeView() {
  const p = byDay(runeDay), r = runes.get(runeDay);
  const head = `<div class="bar3"><button class="back" data-act="tab" data-t="dex" aria-label="도감으로">${ico('back')}</button><span class="ptitle">DAY ${p.day}</span>${r ? `<span class="pill" style="background:${tierOf(r.stage).color}">${tierOf(r.stage).name}</span>` : ''}</div>`;
  if (!r) {
    return `${head}<div class="tablet"><div class="d">${esc(regionOf(p.chapter).name)}</div><div class="p">${esc(p.p)}</div><div class="m">${esc(p.m)}</div></div>
      <div class="panel tight">아직 새기지 않은 룬이에요. 순서가 되면 마을에서 각인할 수 있어요.</div>`;
  }
  const wait = r.due <= now() ? '지금 잊음이가 노리는 중!' : `다음 전투: ${when(r.due)}`;
  const exs = p.ex.map((e, i) => `<div class="spell"><button class="play" data-act="rplay" data-i="${i}" aria-label="듣기">${ico('play')}</button><div class="grow"><div class="en">${markPattern(e.en, p.p, esc)}</div><div class="ko">${esc(e.ko)} · ${e.scene === 'W' ? '직장' : '생활'}</div></div></div>`).join('');
  return `${head}<div class="tablet"><div class="d">${esc(regionOf(p.chapter).name)}</div><div class="p">${esc(p.p)}</div><div class="m">${esc(p.m)}</div><div class="tip">${ico('bulb')} ${esc(p.tip)}</div></div>
    <div class="panel tight row"><span class="grow">${starsOf(r.stage)}</span><span class="small">${wait}</span></div>
    ${exs}
    ${runePractice ? questionCard(runePractice, '연습 (기록 안 남음)') : `<button class="btn block mint" data-act="practice">${ico('mic')}말하기 연습</button>`}
    <div class="small" style="color:var(--cream);text-align:center">복습 ${r.reviews}번 · 잊은 횟수 ${r.lapses}번</div>`;
}
function when(ms: number) {
  const m = Math.round((ms - now()) / 60000);
  if (m < 60) return `${Math.max(1, m)}분 뒤`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h}시간 뒤` : `${Math.round(h / 24)}일 뒤`;
}

// ───────── 설정·로그인
function settingsView() {
  return `<div class="bar3"><button class="back" data-act="home" aria-label="마을로">${ico('back')}</button><span class="ptitle">설정</span></div>
    <div class="panel"><div class="ttl">하루 새 룬</div><div class="seg">${[1, 2, 3].map((n) => `<button class="${st.perDay === n ? 'on' : ''}" data-act="perday" data-n="${n}">${n}개</button>`).join('')}</div>
      <p class="small muted">1개면 100일 과정이에요. 늘리면 빨리 끝나지만 전투(복습)도 그만큼 늘어나요.</p></div>
    <div class="panel"><div class="ttl">영어 속도</div><div class="seg">${[0.85, 1, 1.15].map((n) => `<button class="${Math.abs(getRate() - n) < 0.01 ? 'on' : ''}" data-act="rate" data-n="${n}">${n === 0.85 ? '느리게' : n === 1 ? '보통' : '조금 빠르게'}</button>`).join('')}</div></div>
    <div class="panel"><div class="ttl">모험가</div><p class="small">${esc(me?.name ?? '')} · LV ${level().lv} · 경험치 ${stats.xp} · 최고 콤보 ${st.bestCombo}<br>1탄 "영어 모험"과 같은 계정·레벨을 써요.</p>
      <div class="row"><a class="btn sm cream" href="../">1탄 열기</a><button class="btn sm cream" data-act="logout">로그아웃</button></div></div>`;
}
function loginView() {
  return `<div style="flex:1"></div><div class="panel" style="text-align:center;display:flex;flex-direction:column;gap:10px">
    <img src="${art('pe-hero')}" alt="" style="height:200px;margin:-110px auto 0">
    <div class="ttl" style="justify-content:center;font-size:24px">패턴 영어</div>
    <p class="small muted" style="margin:0">1탄 "영어 모험"과 같은 이름·비밀번호로 들어와요.</p>
    <label class="field"><span class="small">이름</span><input id="lname" autocomplete="username"></label>
    <label class="field"><span class="small">비밀번호</span><input id="lpass" type="password" autocomplete="current-password"></label>
    <button class="btn block" data-act="login" ${busy ? 'disabled' : ''}>${busy ? '들어가는 중…' : '모험 시작'}</button></div><div style="flex:1"></div>`;
}

// ───────── 모달
function modalView() {
  if (modal === 'levelup') return `<div class="modal" data-act="closemodal"><div class="panel"><img class="hero" src="${art('pe-hero-cast')}" alt=""><div class="ttl" style="justify-content:center">레벨 업!</div><div class="big-n">LV ${level().lv}</div><button class="btn" data-act="closemodal">좋아!</button></div></div>`;
  if (modal === 'learned') return `<div class="modal" data-act="closemodal"><div class="panel"><img class="hero" src="${art('pe-face-happy')}" alt=""><div class="ttl" style="justify-content:center">새 룬 획득!</div><p>${esc(byDay(learn?.day ?? 1).p)}<br><span class="small muted">도감에 새싹 룬으로 들어갔어요</span></p><button class="btn" data-act="closemodal">확인</button></div></div>`;
  if (modal === 'battleEnd' && battle) {
    const b = battle, won = b.results.filter((r) => r.grade === 'good').length, lost = b.results.filter((r) => r.grade !== 'good').length, xp = b.results.reduce((n, r) => n + r.xp, 0);
    return `<div class="modal"><div class="panel"><img class="hero" src="${art(lost ? 'pe-face-wow' : 'pe-hero-cast')}" alt=""><div class="ttl" style="justify-content:center">전투 끝!</div>
      <p>물리침 <b>${won}</b> · 놓침 <b>${lost}</b><br>얻은 경험치 <b>+${xp}</b></p>
      <p class="small muted">${lost ? '놓친 룬은 10분 뒤 다시 나타나요.' : '모든 룬을 지켜 냈어요!'}</p>
      <button class="btn" data-act="endbattle">${ico('castle')}마을로</button></div></div>`;
  }
  return '';
}

// ───────── 그리기
function render() {
  const ch = curChapter();
  let bg = regionOf(ch).bg;
  if (screen === 'battle' || screen === 'boss') bg = 'pe-bg-battle';
  if (screen === 'rune') bg = regionOf(chapterOf(runeDay)).bg;
  if (screen === 'dex') bg = regionOf(dexChapter || ch).bg;
  let body = '';
  const showNav = ['home', 'learn', 'dex'].includes(screen) || (screen === 'learn' && !learn);
  if (screen === 'loading') body = '<div style="flex:1;display:grid;place-items:center"><div class="spin"></div></div>';
  else if (screen === 'login') body = loginView();
  else if (screen === 'home') body = homeView();
  else if (screen === 'learn') body = learn ? learnView() : learnTabView();
  else if (screen === 'battle') body = battleView();
  else if (screen === 'dex') body = dexView();
  else if (screen === 'rune') body = runeView();
  else if (screen === 'boss') body = bossView();
  else if (screen === 'skip') body = skipView();
  else if (screen === 'settings') body = settingsView();
  const typedFocus = (document.activeElement as HTMLInputElement | null)?.id === 'ans';
  const typed = (document.getElementById('ans') as HTMLInputElement | null)?.value;
  const due = dueLeft();
  const navOn = learn ? '' : screen;
  app.innerHTML = `<div class="scene" style="background-image:url(${art(bg)})"></div>
    <main class="page ${showNav && !learn ? '' : 'full'}">${body}</main>
    ${showNav && !learn ? `<nav class="nav"><div class="in">
      <button class="${navOn === 'home' ? 'on' : ''}" data-act="tab" data-t="home">${ico('castle')}마을</button>
      <button class="${navOn === 'learn' ? 'on' : ''}" data-act="tab" data-t="learn">${ico('rune')}배우기</button>
      <button data-act="battle">${ico('sword')}전투${due ? `<span class="dot">${Math.min(due, 30)}</span>` : ''}</button>
      <button class="${navOn === 'dex' ? 'on' : ''}" data-act="tab" data-t="dex">${ico('book')}도감</button></div></nav>` : ''}
    ${modalView()}`;
  const ans = document.getElementById('ans') as HTMLInputElement | null;
  if (ans && typed !== undefined) { ans.value = typed; if (typedFocus) ans.focus(); }
}

// ───────── 버튼 처리
app.addEventListener('pointerdown', () => unlockAudio(), { once: true });
app.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.target as HTMLElement).id === 'ans') (document.querySelector('[data-act="submitTyped"]') as HTMLElement | null)?.click();
  if (e.key === 'Enter' && (e.target as HTMLElement).id === 'lpass') (document.querySelector('[data-act="login"]') as HTMLElement | null)?.click();
});
app.addEventListener('click', async (e) => {
  const el = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
  if (!el) return;
  const act = el.dataset.act!;
  if (act === 'closemodal') { if (e.target === el || el.tagName === 'BUTTON') { modal = ''; render(); } return; }
  // 지금 화면의 문제 카드
  const run = screen === 'battle' ? battle?.run : screen === 'boss' ? boss?.runs[boss.i] : screen === 'skip' ? skip?.runs[skip.i] : screen === 'rune' ? runePractice : screen === 'learn' && learn ? (learn.step === 2 ? learn.speak : learn.step === 3 ? learn.quiz[learn.qi] : null) : null;
  if (run && handleQuestion(run, act, el)) return;
  switch (act) {
    case 'tab': stopAudio(); learn = null; runePractice = null; screen = el.dataset.t as Screen; if (screen === 'dex') dexChapter = 0; render(); window.scrollTo(0, 0); break;
    case 'home': stopAudio(); cancelRecording(); if (screen === 'battle') commitBattle(); learn = null; battle = null; boss = null; skip = null; runePractice = null; screen = 'home'; render(); break;
    case 'learn': {
      const lock = learnLock(progress(), now());
      if (lock.ok) { if (!st.seenIntro) { st.seenIntro = true; saveState(); } startLearn(lock.day); } else { screen = 'learn'; learn = null; render(); }
      break;
    }
    case 'lplay': case 'lnext': learnAct(act, el); break;
    case 'battle': if (!st.seenIntro) { st.seenIntro = true; saveState(); } startBattle(); break;
    case 'bnext': nextBattle(); break;
    case 'endbattle': modal = ''; battle = null; screen = 'home'; claimQuests(); render(); break;
    case 'boss': startBoss(Number(el.dataset.c)); break;
    case 'bossnext': bossNext(); break;
    case 'skip': startSkip(Number(el.dataset.c)); break;
    case 'skipnext': skipNext(); break;
    case 'skipstop': if (skip) { skip.runs = skip.runs.slice(0, skip.i); skip.i = Math.max(0, skip.runs.length - 1); skipNext(); } break;
    case 'dexch': dexChapter = Number(el.dataset.c); render(); break;
    case 'open': runeDay = Number(el.dataset.d); runePractice = null; screen = 'rune'; render(); window.scrollTo(0, 0); break;
    case 'rplay': say(byDay(runeDay).ex[Number(el.dataset.i)].en, 3); break;
    case 'practice': {
      const p = byDay(runeDay), i = Math.floor(rnd() * 3);
      runePractice = newRun({ kind: 'speak', day: p.day, ex: i, en: p.ex[i].en, ko: p.ex[i].ko });
      onFinish = () => {};
      render(); break;
    }
    case 'perday': st.perDay = Number(el.dataset.n); saveState(); render(); break;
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
    const [data, s] = await Promise.all([papi.load(), api.stats()]);
    me = data.user;
    runes = new Map(data.progress.map((r) => [r.day, r]));
    st = { ...st, ...(data.state ?? {}) };
    if (!st.today || st.today.date !== kstDay()) st.today = emptyToday(kstDay());
    stats = { xp: s.xp ?? 0, streak: s.streak ?? 0, last_study_day: s.last_study_day ?? null };
    screen = 'home';
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) { screen = 'login'; } else { toast(errMsg(e)); screen = 'login'; }
  }
  render();
}
setOnLoggedOut(() => { me = null; screen = 'login'; render(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && screen === 'home') render(); });
boot();
