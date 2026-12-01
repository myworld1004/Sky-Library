import "server-only";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";

/**
 * 새 책 알림 보내기 (서버). FIREBASE_SERVICE_ACCOUNT (서비스 계정 JSON 전체)가 있어야 동작한다.
 * 키는 Vercel 환경 변수에만 두고 코드·저장소에는 넣지 않는다.
 */
export function pushEnabled(): boolean {
  return !!process.env.FIREBASE_SERVICE_ACCOUNT;
}

let app: App | null = null;
function admin(): App {
  if (app) return app;
  app = getApps()[0] ?? initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT!)) });
  return app;
}

export interface NotifyDeps {
  verifyUid: (idToken: string) => Promise<string>;
  isMember: (familyId: string, uid: string) => Promise<boolean>;
  tokens: (familyId: string) => Promise<{ id: string; token: string }[]>;
  send: (tokens: string[], title: string, body: string) => Promise<boolean[]>; // 토큰별 성공 여부
  removeToken: (familyId: string, id: string) => Promise<void>;
}

export function adminDeps(): NotifyDeps {
  const db = getFirestore(admin());
  return {
    verifyUid: async (t) => (await getAuth(admin()).verifyIdToken(t)).uid,
    isMember: async (fid, uid) => (await db.doc(`families/${fid}/members/${uid}`).get()).exists,
    tokens: async (fid) => (await db.collection(`families/${fid}/pushTokens`).get()).docs.map((d) => ({ id: d.id, token: d.get("token") as string })),
    send: async (tokens, title, body) => {
      const res = await getMessaging(admin()).sendEachForMulticast({
        tokens,
        notification: { title, body },
        webpush: { fcmOptions: { link: "/parent" }, notification: { icon: "/icon-192.png", badge: "/icon-192.png" } },
      });
      return res.responses.map((r) => r.success || !["messaging/registration-token-not-registered", "messaging/invalid-registration-token"].includes(r.error?.code ?? ""));
    },
    removeToken: async (fid, id) => {
      await db.doc(`families/${fid}/pushTokens/${id}`).delete();
    },
  };
}

/** 가족 구성원 확인 → 가족의 알림 받는 폰들에 보내기 (보낸 폰은 제외), 만료된 토큰은 정리 */
export async function notifyNewBook(
  deps: NotifyDeps,
  input: { idToken: string; familyId: string; childName: string; title: string; exceptToken?: string | null },
): Promise<{ sent: number }> {
  const uid = await deps.verifyUid(input.idToken);
  if (!(await deps.isMember(input.familyId, uid))) throw new Error("not-member");
  const targets = (await deps.tokens(input.familyId)).filter((t) => t.token && t.token !== input.exceptToken);
  if (!targets.length) return { sent: 0 };
  const name = input.childName.slice(0, 20);
  const book = input.title.slice(0, 60);
  const ok = await deps.send(
    targets.map((t) => t.token),
    "📚 새 책이 올라왔어요",
    `${name}: ‘${book}’ — 부모 메뉴에서 읽음 인정을 해주세요`,
  );
  await Promise.all(targets.map((t, i) => (ok[i] ? null : deps.removeToken(input.familyId, t.id))));
  return { sent: ok.filter(Boolean).length };
}
