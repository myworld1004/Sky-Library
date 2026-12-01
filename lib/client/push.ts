import { deleteDoc, doc, setDoc } from "firebase/firestore";
import { deleteToken, getMessaging, getToken, isSupported } from "firebase/messaging";
import { getDb, getFirebaseAuth } from "../firebase";

/**
 * 새 책 알림 (휴대폰 쪽). 부모 폰에서 켜 두면, 아이가 책을 올릴 때 알림이 온다.
 * 아이폰은 홈 화면에 추가한 앱에서만 알림을 받을 수 있다.
 */
const VAPID = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
const LOCAL_KEY = "sky:pushToken";

export type PushSupport = "ok" | "needs-install" | "unsupported" | "not-configured";

export async function pushSupport(): Promise<PushSupport> {
  if (!VAPID) return "not-configured";
  if (typeof window === "undefined") return "unsupported";
  if (!("Notification" in window) || !("serviceWorker" in navigator)) {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const standalone = (navigator as Navigator & { standalone?: boolean }).standalone || matchMedia("(display-mode: standalone)").matches;
    return ios && !standalone ? "needs-install" : "unsupported";
  }
  return (await isSupported().catch(() => false)) ? "ok" : "unsupported";
}

export function myPushToken(): string | null {
  try {
    return localStorage.getItem(LOCAL_KEY);
  } catch {
    return null;
  }
}

async function tokenId(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest).slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function enablePush(familyId: string): Promise<void> {
  if ((await Notification.requestPermission()) !== "granted") {
    throw new Error("알림이 허용되지 않았어요. 폰 설정에서 이 앱의 알림을 켜주세요.");
  }
  const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
  const token = await getToken(getMessaging(), { vapidKey: VAPID, serviceWorkerRegistration: registration });
  if (!token) throw new Error("알림을 켜지 못했어요. 잠시 뒤에 다시 해주세요.");
  const user = getFirebaseAuth().currentUser;
  await setDoc(doc(getDb(), "families", familyId, "pushTokens", await tokenId(token)), {
    token,
    uid: user?.uid ?? "",
    email: user?.email ?? "",
    createdAt: Date.now(),
  });
  try {
    localStorage.setItem(LOCAL_KEY, token);
  } catch {
    // 저장이 막힌 브라우저: 이 폰에서 보낸 책도 알림이 올 수 있음
  }
}

export async function disablePush(familyId: string): Promise<void> {
  const token = myPushToken();
  if (token) await deleteDoc(doc(getDb(), "families", familyId, "pushTokens", await tokenId(token))).catch(() => {});
  await deleteToken(getMessaging()).catch(() => {});
  try {
    localStorage.removeItem(LOCAL_KEY);
  } catch {
    // 무시
  }
}

/** 아이가 책을 올리면 가족 폰들에 알림 (실패해도 책 저장에는 영향 없음) */
export async function notifyNewBook(familyId: string, childName: string, title: string): Promise<void> {
  try {
    const idToken = await getFirebaseAuth().currentUser?.getIdToken();
    if (!idToken) return;
    await fetch("/api/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ familyId, childName, title, exceptToken: myPushToken() }),
    });
  } catch {
    // 알림은 부가 기능
  }
}
