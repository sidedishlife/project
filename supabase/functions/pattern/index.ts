// 패턴 영어(2탄) 서버. 1탄 서버(api)와 같은 DB·로그인·Gemini 키를 쓰지만 별도 함수로 둬서 1탄에 영향을 주지 않는다.
// 주소: https://<project>.supabase.co/functions/v1/pattern/<경로>
import { createClient } from 'npm:@supabase/supabase-js@2';
import { patternSchedule, firstDue, INTERVALS, type Grade } from '../api/srs.ts';
import { initPush, sendPush, type Sub } from '../api/push.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

const CORS = {
  'Access-Control-Allow-Origin': '*', // 쿠키 없이 토큰으로만 인증
  'Access-Control-Allow-Headers': 'authorization, content-type, x-client-info, apikey',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
};
class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });

// ── 로그인 (1탄과 같은 세션 표)
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
async function requireUser(req: Request) {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, '로그인이 필요해요');
  const { data, error } = await db.from('sessions').select('expires_at, users(id, name)').eq('token_hash', await sha256(token)).maybeSingle();
  if (error) throw new HttpError(500, error.message);
  if (!data || new Date(data.expires_at) < new Date()) throw new HttpError(401, '로그인이 만료됐어요. 다시 로그인해 주세요');
  return data.users as unknown as { id: string; name: string };
}

// ── Gemini (1탄 설정의 글 모델 순서를 그대로 씀)
type ModelOpt = [string, number] | [string, number, string];
let MODELS: ModelOpt[] = [['gemini-flash-latest', 12_000], ['gemini-flash-lite-latest', 20_000]];
let modelsAt = 0;
async function loadModels() {
  if (Date.now() - modelsAt < 60_000) return;
  modelsAt = Date.now();
  const { data } = await db.from('app_config').select('value').eq('key', 'text_models').maybeSingle();
  try {
    const v = typeof data?.value === 'string' ? JSON.parse(data.value) : data?.value;
    if (Array.isArray(v) && v.length && v.every((x) => Array.isArray(x) && typeof x[0] === 'string')) MODELS = v;
  } catch { /* 기본값 유지 */ }
}
const S = (description: string) => ({ type: 'STRING', description });
async function askJSON(system: string, user: string, schema: object) {
  const key = Deno.env.get('GEMINI_API_KEY') ?? '';
  if (!key) throw new HttpError(503, 'Gemini 키가 서버에 없어요');
  await loadModels();
  let last = '';
  for (const [m, timeoutMs, think] of MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: schema, maxOutputTokens: 1024, temperature: 0.7, ...(think ? { thinkingConfig: { thinkingLevel: think } } : {}) },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    }).catch(() => null);
    if (!res) { last = `${m} 응답 없음`; continue; }
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok) { last = `${m} ${res.status}`; if ([429, 500, 503, 404].includes(res.status)) continue; break; }
    const text = (body?.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('');
    try { return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { last = `${m} 답 형식 오류`; }
  }
  console.error('gemini failed', last);
  throw new HttpError(503, '지금 AI가 붐벼요. 잠시 뒤 다시 해 주세요');
}
const str = (v: unknown, n = 300) => String(v ?? '').trim().slice(0, n);

const TASK_SYSTEM = `당신은 한국인 영어 학습자를 위한 패턴 영어 출제자입니다.
주어진 영어 패턴을 써야만 자연스럽게 말할 수 있는 새로운 한국어 문장을 하나 만듭니다.
- 이미 아는 예문과 겹치지 않는 새 상황 (생활 또는 직장).
- 쉬운 생활 어휘만. 영어로 6~12단어 정도가 되는 길이.
- 한국어는 패턴의 한국어 뜻풀이 말투(반말/존댓말)를 따릅니다.
- sample_en은 반드시 그 패턴을 그대로 포함합니다.`;
const TASK = { type: 'OBJECT', properties: { ko: S('학습자가 영어로 말할 한국어 문장'), sample_en: S('그 패턴을 쓴 자연스러운 영어 정답 예시') }, required: ['ko', 'sample_en'], propertyOrdering: ['ko', 'sample_en'] };

const SCENE_HINT: Record<string, string> = {
  work: '상황: 직장. 학습자는 EPC(플랜트 설계·조달·시공) 회사 직원입니다. 설계 검토, 도면, 공정·일정, 입찰, 협력사, 현장, 보고, 회의 같은 실제 업무 장면으로.',
  life: '상황: 일상생활(가족, 친구, 건강, 취미, 집안일, 여행 등).',
};
const STORY_SYSTEM = `당신은 한국인 영어 학습자를 위한 말하기 미션 작가입니다.
주어진 영어 패턴 3개를 순서대로 하나씩 써서, 이어지는 짧은 이야기 3줄을 만듭니다.
- 한 줄에 패턴 하나. 줄마다 그 패턴을 그대로 포함한 자연스러운 영어 문장(6~12단어)과 그 한국어 뜻.
- 세 줄이 한 사람의 하루처럼 자연스럽게 이어지게. 쉬운 생활 어휘만.
- 한국어는 반말, 학습자가 보고 영어로 말할 문장.`;
const STORY = {
  type: 'OBJECT',
  properties: { lines: { type: 'ARRAY', items: { type: 'OBJECT', properties: { ko: S('한국어 문장'), en: S('패턴을 쓴 영어 문장') }, required: ['ko', 'en'], propertyOrdering: ['ko', 'en'] } } },
  required: ['lines'],
};

const CHECK_SYSTEM = `You grade a Korean learner's English answer. The learner had to say the Korean sentence in English using the given pattern.
Be fair and encouraging: accept any natural, correct answer even if it differs from the sample.
- grammar_ok: false only for errors a native speaker would clearly notice. Ignore capitalization, punctuation, contractions. If the answer came from speech recognition, ignore small slips like a/the.
- meaning_ok: true if the main meaning of the Korean sentence is conveyed.
- corrected: minimal fix of the learner's answer that keeps the pattern (unchanged if already fine).
- comment_ko: one short, warm Korean sentence (praise, or the one thing to fix).
- ko: natural Korean translation of "corrected" (반말).
If the task says FREE, the learner made up their own sentence: meaning_ok = true if it is a sensible sentence about their life.`;
const CHECK = {
  type: 'OBJECT',
  properties: { grammar_ok: { type: 'BOOLEAN' }, meaning_ok: { type: 'BOOLEAN' }, corrected: S('minimal fix'), comment_ko: S('Korean feedback'), ko: S('Korean translation of corrected') },
  required: ['grammar_ok', 'meaning_ok', 'corrected', 'comment_ko', 'ko'],
  propertyOrdering: ['grammar_ok', 'meaning_ok', 'corrected', 'comment_ko', 'ko'],
};

// ── 알림: 매시 정각에 '그 시간(한국 시각)'으로 알림을 정한 사람에게 보냄
async function config(keys: string[]): Promise<Record<string, string>> {
  const { data } = await db.from('app_config').select('key, value').in('key', keys);
  return Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
}
const kstNow = () => new Date(Date.now() + 9 * 3600_000);
/** 보낼 내용: 흐려진 룬이 있으면 전투, 없고 오늘 새 룬을 안 배웠으면 각인. 둘 다 아니면 보내지 않음 */
async function messageFor(userId: string, state: any, force = false) {
  const { count } = await db.from('pattern_progress').select('day', { count: 'exact', head: true }).eq('user_id', userId).lte('due', new Date().toISOString());
  if (count) return { title: '잊음이가 나타났어요', body: `흐려진 룬 ${count}개를 잊음이가 노리고 있어요. 지금 구해 주세요!`, url: './' };
  const today = kstNow().toISOString().slice(0, 10);
  const learned = state?.today?.date === today ? Number(state.today.learned ?? 0) : 0;
  if (learned < Number(state?.perDay ?? 1)) return { title: '오늘의 새 룬', body: '오늘의 새 룬을 새길 시간이에요. 5분이면 돼요!', url: './' };
  return force ? { title: '알림 시험', body: '알림이 잘 와요. 지금은 할 일이 없어요', url: './' } : null;
}
async function pushTo(userId: string, payload: { title: string; body: string; url: string }) {
  const { data: subs } = await db.from('pattern_push').select('id, endpoint, keys').eq('user_id', userId);
  const r = { sent: 0, removed: 0, failed: [] as string[] };
  for (const s of subs ?? []) {
    const res = await sendPush({ endpoint: s.endpoint, keys: s.keys } as Sub, payload);
    if (res === 'ok') r.sent++;
    else if (res === 'gone') { await db.from('pattern_push').delete().eq('id', s.id); r.removed++; }
    else r.failed.push(res);
  }
  return r;
}
async function pushReady() {
  const cfg = await config(['vapid_public', 'vapid_private']);
  if (!initPush(cfg.vapid_public, cfg.vapid_private)) throw new HttpError(500, '알림 열쇠가 설정되지 않았어요');
}

// ── 경로
const P_COLS = 'day, stage, due, reviews, lapses, learned_at';
const S_COLS = 'id, day, en, ko, scene, created_at';
const toS = (r: any) => ({ ...r, created_at: new Date(r.created_at).getTime() });
const toP = (r: any) => ({ ...r, due: new Date(r.due).getTime(), learned_at: new Date(r.learned_at).getTime() });
function validDay(v: unknown) {
  const d = Number(v);
  if (!Number.isInteger(d) || d < 1 || d > 10000) throw new HttpError(400, 'DAY 번호가 올바르지 않아요'); // 101~ = 나의 실전 룬
  return d;
}

async function route(req: Request): Promise<Response> {
  const path = new URL(req.url).pathname.replace(/^.*\/pattern(?=\/|$)/, '') || '/';
  const m = req.method;
  const body = async (): Promise<any> => (m === 'GET' ? {} : await req.json().catch(() => { throw new HttpError(400, '요청 형식이 올바르지 않아요'); }));

  // 매시 정각 (DB 예약 작업이 비밀값과 함께 부름)
  if (m === 'POST' && path === '/cron') {
    const cfg = await config(['cron_secret']);
    if (!cfg.cron_secret || req.headers.get('x-cron-secret') !== cfg.cron_secret) throw new HttpError(403, '허용되지 않은 호출');
    await pushReady();
    const hour = kstNow().getUTCHours();
    const { data: rows } = await db.from('pattern_state').select('user_id, data').eq('data->notify->>on', 'true').eq('data->notify->>hour', String(hour));
    const out = { hour, users: 0, sent: 0, removed: 0, failed: 0 };
    for (const r of rows ?? []) {
      const msg = await messageFor(r.user_id, r.data);
      if (!msg) continue;
      out.users++;
      const res = await pushTo(r.user_id, msg);
      out.sent += res.sent; out.removed += res.removed; out.failed += res.failed.length;
    }
    return json(out);
  }
  if (m === 'GET' && path === '/push/key') return json({ key: (await config(['vapid_public'])).vapid_public ?? '' });

  const user = await requireUser(req);

  // 알림 받기 등록(POST) / 해제(PUT) / 시험 발송
  if (path === '/push') {
    const b = await body();
    if (m === 'POST') {
      const sub = b.subscription as Sub;
      if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) throw new HttpError(400, '알림 등록 정보가 올바르지 않아요');
      const { error } = await db.from('pattern_push').upsert({ user_id: user.id, endpoint: sub.endpoint, keys: sub.keys }, { onConflict: 'endpoint' });
      if (error) throw new HttpError(500, error.message);
      return json({ ok: true });
    }
    if (m === 'PUT') {
      await db.from('pattern_push').delete().eq('user_id', user.id).eq('endpoint', String(b.endpoint ?? ''));
      return json({ ok: true });
    }
  }
  if (m === 'POST' && path === '/push/test') {
    await pushReady();
    const { data: st } = await db.from('pattern_state').select('data').eq('user_id', user.id).maybeSingle();
    return json(await pushTo(user.id, (await messageFor(user.id, st?.data, true))!));
  }

  // 내 룬 전체 + 앱 상태
  if (m === 'GET' && path === '/') {
    const [{ data: rows, error }, { data: st }, { data: sens }] = await Promise.all([
      db.from('pattern_progress').select(P_COLS).eq('user_id', user.id).order('day'),
      db.from('pattern_state').select('data').eq('user_id', user.id).maybeSingle(),
      db.from('pattern_sentences').select(S_COLS).eq('user_id', user.id).order('id', { ascending: false }).limit(2000),
    ]);
    if (error) throw new HttpError(500, error.message);
    return json({ user, progress: rows.map(toP), state: st?.data ?? {}, sentences: (sens ?? []).map(toS) });
  }
  if (path === '/sentence') {
    const b = await body();
    if (m === 'POST') {
      const en = str(b.en), ko = str(b.ko, 200), scene = b.scene === 'work' ? 'work' : 'life';
      if (!en) throw new HttpError(400, '문장이 비어 있어요');
      const { data, error } = await db.from('pattern_sentences').insert({ user_id: user.id, day: validDay(b.day), en, ko, scene }).select(S_COLS).single();
      if (error) throw new HttpError(500, error.message);
      return json({ sentence: toS(data) }, 201);
    }
    if (m === 'PUT') {
      await db.from('pattern_sentences').delete().eq('user_id', user.id).eq('id', Number(b.id));
      return json({ ok: true });
    }
  }
  if (m === 'POST' && path === '/story') {
    const raw = (await body()).patterns;
    const pats = (Array.isArray(raw) ? raw : []).slice(0, 3).map((x: any) => ({ p: str(x?.p, 80), m: str(x?.m, 120) })).filter((x) => x.p);
    if (pats.length < 1) throw new HttpError(400, '패턴이 필요해요');
    const r = await askJSON(STORY_SYSTEM, pats.map((x, i) => `${i + 1}. ${x.p} (${x.m})`).join('\n'), STORY);
    const lines = (Array.isArray(r?.lines) ? r.lines : []).slice(0, pats.length).map((l: any) => ({ ko: str(l?.ko, 200), en: str(l?.en, 300) }));
    if (lines.length < pats.length || lines.some((l: any) => !l.ko || !l.en)) throw new HttpError(502, '이야기를 만들지 못했어요');
    return json({ lines });
  }
  // 새 룬 각인: 10분 뒤 첫 복습 (이미 있으면 그대로)
  if (m === 'POST' && path === '/learn') {
    const day = validDay((await body()).day);
    const { data: have } = await db.from('pattern_progress').select(P_COLS).eq('user_id', user.id).eq('day', day).maybeSingle();
    if (have) return json({ rune: toP(have) });
    const { data, error } = await db.from('pattern_progress').insert({ user_id: user.id, day, stage: 0, due: new Date(firstDue()).toISOString() }).select(P_COLS).single();
    if (error) throw new HttpError(500, error.message);
    return json({ rune: toP(data) }, 201);
  }
  // 실력 테스트 통과: 실버(2단계)에서 시작, 3일 뒤 복습
  if (m === 'POST' && path === '/skip') {
    const raw = (await body()).days;
    const days = [...new Set((Array.isArray(raw) ? raw : []).map(validDay))].slice(0, 30);
    if (!days.length) return json({ runes: [] });
    const { data: have } = await db.from('pattern_progress').select('day').eq('user_id', user.id).in('day', days);
    const fresh = days.filter((d) => !(have ?? []).some((h) => h.day === d));
    if (!fresh.length) return json({ runes: [] });
    const due = new Date(Date.now() + INTERVALS[2]).toISOString();
    const { data, error } = await db.from('pattern_progress').insert(fresh.map((day) => ({ user_id: user.id, day, stage: 2, due }))).select(P_COLS);
    if (error) throw new HttpError(500, error.message);
    return json({ runes: data.map(toP) });
  }
  // 복습 채점 → 다음 복습 시각 (틀리면 2단계 하락)
  if (m === 'POST' && path === '/review') {
    const b = await body();
    const day = validDay(b.day), grade = b.grade as Grade;
    if (!['again', 'hard', 'good'].includes(grade)) throw new HttpError(400, '채점 값이 올바르지 않아요');
    const { data: cur } = await db.from('pattern_progress').select(P_COLS).eq('user_id', user.id).eq('day', day).maybeSingle();
    if (!cur) throw new HttpError(404, '아직 배우지 않은 패턴이에요');
    const next = patternSchedule({ stage: cur.stage, reviews: cur.reviews, lapses: cur.lapses }, grade);
    const { data, error } = await db.from('pattern_progress')
      .update({ stage: next.stage, reviews: next.reviews, lapses: next.lapses, due: new Date(next.due).toISOString(), updated_at: new Date().toISOString() })
      .eq('user_id', user.id).eq('day', day).select(P_COLS).single();
    if (error) throw new HttpError(500, error.message);
    return json({ rune: toP(data) });
  }
  // 도감 카드에서 '헷갈려요' 표시한 룬: 등급은 그대로, 복습 시각만 지금으로 당김 (다음 전투에서 정식 채점)
  if (m === 'POST' && path === '/soon') {
    const b = await body();
    const days = (Array.isArray(b.days) ? b.days : []).slice(0, 200).map(validDay);
    if (!days.length) return json({ runes: [] });
    const nowIso = new Date().toISOString();
    const { data, error } = await db.from('pattern_progress').update({ due: nowIso, updated_at: nowIso })
      .eq('user_id', user.id).in('day', days).gt('due', nowIso).select(P_COLS);
    if (error) throw new HttpError(500, error.message);
    return json({ runes: (data ?? []).map(toP) });
  }
  // 앱 상태(오늘 퀘스트·보스·설정)는 통째로 저장
  if (m === 'PUT' && path === '/state') {
    const data = (await body()).data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new HttpError(400, '저장할 내용이 올바르지 않아요');
    if (JSON.stringify(data).length > 60_000) throw new HttpError(400, '저장할 내용이 너무 커요');
    const { error } = await db.from('pattern_state').upsert({ user_id: user.id, data, updated_at: new Date().toISOString() });
    if (error) throw new HttpError(500, error.message);
    return json({ ok: true });
  }
  // 응용 문제 만들기
  if (m === 'POST' && path === '/task') {
    const b = await body();
    const list = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => str(x, 200)).filter(Boolean).slice(0, 6);
    if (!b.pattern) throw new HttpError(400, '패턴이 필요해요');
    const ex = list(b.examples), avoid = list(b.avoid);
    const scene = SCENE_HINT[b.scene] ?? '';
    const r = await askJSON(TASK_SYSTEM, `${scene ? scene + '\n' : ''}패턴: ${str(b.pattern, 80)}\n뜻: ${str(b.meaning, 120)}\n쓰임: ${str(b.tip, 200)}\n이미 아는 예문:\n${ex.map((e) => `- ${e}`).join('\n')}${avoid.length ? `\n최근 문제(피할 것):\n${avoid.map((e) => `- ${e}`).join('\n')}` : ''}`, TASK);
    const ko = str(r?.ko, 200), sample_en = str(r?.sample_en, 300);
    if (!ko || !sample_en) throw new HttpError(502, '문제를 만들지 못했어요. 다시 해 주세요');
    return json({ ko, sample_en });
  }
  // 응용 답 채점
  if (m === 'POST' && path === '/check') {
    const b = await body();
    const answer = str(b.answer);
    if (!answer) throw new HttpError(400, '답이 비어 있어요');
    const task = b.free ? 'FREE (the learner made up their own sentence with the pattern)' : `Korean: ${str(b.ko, 200)}\nSample answer: ${str(b.sample_en)}`;
    const r = await askJSON(CHECK_SYSTEM, `Pattern: ${str(b.pattern, 80)} (${str(b.meaning, 120)})\n${task}\nLearner (${b.spoken ? 'speech recognition' : 'typed'}): ${answer}`, CHECK);
    return json({ grammar_ok: !!r?.grammar_ok, meaning_ok: !!r?.meaning_ok, corrected: str(r?.corrected) || str(b.sample_en), comment_ko: str(r?.comment_ko, 200), ko: str(r?.ko, 200) });
  }
  throw new HttpError(404, `없는 기능이에요 (${m} ${path})`);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    return await route(req);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: '서버 오류가 났어요. 잠시 후 다시 시도해 주세요' }, 500);
  }
});
