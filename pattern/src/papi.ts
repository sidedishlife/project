// 패턴 영어 서버(Supabase 'pattern' 함수) 호출. 로그인은 1탄과 같은 토큰
import { getToken, setToken, ApiError } from '../../src/api';
import type { Rune } from './rules';
import type { Mine } from './content';

const BASE = 'https://avtncptgsubamsfhxorz.supabase.co/functions/v1/pattern';
export let onLoggedOut = () => {};
export const setOnLoggedOut = (f: () => void) => { onLoggedOut = f; };

async function req<T>(method: string, path: string, body?: unknown, timeoutMs = 45_000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
      keepalive: method === 'PUT', // 앱을 닫아도 상태 저장은 끝까지
    });
  } catch (e: any) {
    throw new ApiError(0, e?.name === 'TimeoutError' ? '서버 응답이 너무 늦어요. 다시 해 주세요' : '인터넷 연결을 확인해 주세요');
  }
  const data: any = await res.json().catch(() => ({}));
  if (res.status === 401) { setToken(''); onLoggedOut(); }
  if (!res.ok) throw new ApiError(res.status, data.error ?? `오류가 났어요 (${res.status})`);
  return data as T;
}

export interface Task { ko: string; sample_en: string }
export interface Check { grammar_ok: boolean; meaning_ok: boolean; corrected: string; comment_ko: string; ko?: string }

export const papi = {
  load: () => req<{ user: { id: string; name: string }; progress: Rune[]; state: any; sentences?: Mine[] }>('GET', '/'),
  learn: (day: number) => req<{ rune: Rune }>('POST', '/learn', { day }).then((r) => r.rune),
  skip: (days: number[]) => req<{ runes: Rune[] }>('POST', '/skip', { days }).then((r) => r.runes),
  review: (day: number, grade: string) => req<{ rune: Rune }>('POST', '/review', { day, grade }).then((r) => r.rune),
  soon: (days: number[]) => req<{ runes: Rune[] }>('POST', '/soon', { days }).then((r) => r.runes),
  saveState: (data: unknown) => req<{ ok: true }>('PUT', '/state', { data }),
  task: (p: { pattern: string; meaning: string; tip: string; examples: string[]; avoid: string[]; scene?: 'work' | 'life' }) => req<Task>('POST', '/task', p, 40_000),
  pushKey: () => req<{ key: string }>('GET', '/push/key').then((r) => r.key),
  pushSubscribe: (subscription: unknown) => req<{ ok: true }>('POST', '/push', { subscription }),
  pushUnsubscribe: (endpoint: string) => req<{ ok: true }>('PUT', '/push', { endpoint }),
  pushTest: () => req<{ sent: number; removed: number; failed: string[] }>('POST', '/push/test', {}),
  check: (p: { pattern: string; meaning: string; ko?: string; sample_en?: string; answer: string; spoken: boolean; free?: boolean }) => req<Check>('POST', '/check', p, 40_000),
  story: (patterns: { p: string; m: string }[]) => req<{ lines: { ko: string; en: string }[] }>('POST', '/story', { patterns }, 40_000).then((r) => r.lines),
  addSentence: (s: { day: number; en: string; ko: string; scene: 'work' | 'life' }) => req<{ sentence: Mine }>('POST', '/sentence', s).then((r) => r.sentence),
  delSentence: (id: number) => req<{ ok: true }>('PUT', '/sentence', { id }),
};
