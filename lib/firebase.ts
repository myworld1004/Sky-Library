import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import {
  connectFirestoreEmulator,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";

/**
 * Firebase 설정값은 공개돼도 되는 값이에요 (데이터 보호는 firestore.rules 가 맡아요).
 * 우리 가족 프로젝트(sky-library-199b7) 값이 기본으로 들어 있고, 다른 프로젝트를 쓰려면 NEXT_PUBLIC_FIREBASE_* 로 바꿔요.
 */
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyCdef4u0hxz11iNTJ-sdhbMzEYyO5WMmPU",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "sky-library-199b7.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "sky-library-199b7",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:982077946845:web:9ec449d5d20b76a71ad434",
};

const useEmulator = process.env.NEXT_PUBLIC_FIREBASE_EMULATOR === "1";

export function firebaseConfigured(): boolean {
  return useEmulator || !!(config.apiKey && config.projectId);
}

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

function init() {
  if (app) return;
  app =
    getApps()[0] ??
    initializeApp(useEmulator ? { apiKey: "demo-key", projectId: "demo-sky-library", appId: "demo" } : config);
  auth = getAuth(app);
  db = initializeFirestore(app, {
    // 휴대폰에 저장해 두어 인터넷이 끊겨도 보이고, 연결되면 자동으로 올라가요
    localCache:
      typeof window === "undefined"
        ? memoryLocalCache()
        : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  if (useEmulator) {
    const host = process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_HOST ?? "127.0.0.1";
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, host, 8080);
  }
}

export function getFirebaseAuth(): Auth {
  init();
  return auth!;
}

export function getDb(): Firestore {
  init();
  return db!;
}
