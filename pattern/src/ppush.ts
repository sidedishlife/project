// 패턴 영어 복습 알림 (웹 푸시). 1탄 알림과 따로 등록됨 (/pattern/ 범위의 서비스 워커)
// 아이폰: iOS 16.4 이상 + 사파리 공유 → '홈 화면에 추가'로 설치한 앱에서만 알림을 받을 수 있음
import { papi } from './papi';

const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

export interface PushInfo { on: boolean; can: boolean; note: string }
export async function pushInfo(): Promise<PushInfo> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return { on: false, can: false, note: isIOS() && !standalone()
      ? '아이폰은 사파리 아래 공유 버튼 → "홈 화면에 추가"로 설치한 뒤, 홈 화면의 패턴 영어 아이콘으로 열어야 알림을 켤 수 있어요'
      : '이 브라우저는 알림을 지원하지 않아요' };
  }
  if (Notification.permission === 'denied') return { on: false, can: false, note: '알림이 차단돼 있어요. 휴대폰 설정 → 알림에서 패턴 영어를 허용해 주세요' };
  const reg = await navigator.serviceWorker.getRegistration('./');
  const sub = await reg?.pushManager.getSubscription();
  return { on: !!sub, can: true, note: '' };
}
function keyBytes(b64: string) {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
/** 알림 켜기: 권한 → 서비스 워커 → 구독 → 서버에 등록 */
export async function pushOn() {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('알림을 허용해야 받을 수 있어요');
  const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
  await navigator.serviceWorker.ready;
  const key = await papi.pushKey();
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
  await papi.pushSubscribe(sub.toJSON());
}
export async function pushOff() {
  const reg = await navigator.serviceWorker.getRegistration('./');
  const sub = await reg?.pushManager.getSubscription();
  if (sub) { await papi.pushUnsubscribe(sub.endpoint).catch(() => {}); await sub.unsubscribe(); }
}
