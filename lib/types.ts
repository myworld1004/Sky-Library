/** 도서 검색·인식 결과로 얻는 책 정보 (서버 ↔ 클라이언트 공통) */
export interface BookInfo {
  isbn: string | null; // ISBN-13 우선
  title: string;
  authors: string[];
  publisher: string;
  publishedDate: string; // "YYYY-MM-DD" 또는 "YYYY" (모르면 "")
  description: string; // 출판사·API가 제공한 원문 소개
  coverUrl: string | null; // 공식 표지 이미지 URL
}

export type RecordStatus = "pending" | "approved" | "rejected";

/** 책장 한 칸 = 독서 기록 하나 */
export interface ReadingRecord {
  id: string;
  childId: string;
  isbn: string | null;
  title: string;
  authors: string[];
  publisher: string;
  publishedDate: string;
  summary: string; // 아이 눈높이 줄거리
  description: string; // 원문 소개
  coverPhoto: string | null; // 아이가 찍은 표지 사진 (작게 줄인 JPEG data URL)
  coverUrl: string | null; // 공식 표지 (사진이 없거나 교체했을 때)
  readDate: string; // YYYY-MM-DD
  rating: number; // 1~5
  review: string; // 한 줄 감상
  status: RecordStatus;
  /** 권수에 포함되는지. 다시 읽은 책은 승인돼도 false */
  counted: boolean;
  createdAt: number;
  decidedAt: number | null;
  decidedBy?: string | null; // 인정/거절한 가족의 이메일
}

export interface Child {
  id: string;
  nickname: string;
  avatar: string; // 이모지
  createdAt: number;
  /** 아래 값은 승인·사용 때 트랜잭션으로만 바뀐다 */
  countedBooks: number; // 인정된 권수 (다시 읽은 책 제외)
  balance: number; // 포인트 잔액
  achieved: number[]; // 이미 지급한(또는 앱 쓰기 전에 지난) 구간 (50, 100 …)
  startingBooks?: number; // 앱을 쓰기 전에 읽은 책 (권수에 포함)
  /** 책 몬스터 도감: 친구 id → 만난 횟수 */
  monsters?: Record<string, number>;
  hatched?: number; // 지금까지 깨어난 알 수
  unseenHatches?: string[]; // 아직 아이에게 보여주지 않은 새 친구들
}

export interface Settings {
  pinHash: string;
  rewardStep: number; // 몇 권마다 (기본 50)
  rewardPoints: number; // 지급 포인트 (기본 5000)
}

export type PointKind = "milestone" | "spend";

/** 포인트 장부. 수정 없이 추가만 한다. 잔액 = amount 합계 */
export interface PointEntry {
  id: string;
  childId: string;
  amount: number; // 지급 +, 사용 -
  kind: PointKind;
  reason: string;
  createdAt: number;
  by?: string; // 사용 처리한 가족의 이메일
}

/** 달성 구간 이력. id = `${childId}:${threshold}` 로 중복 지급을 막는다 */
export interface Milestone {
  id: string;
  childId: string;
  threshold: number; // 50, 100, 150 …
  points: number;
  achievedAt: number;
  celebrated: boolean; // 아이에게 축하 화면을 보여줬는지
}

export const DEFAULT_REWARD_STEP = 50;
export const DEFAULT_REWARD_POINTS = 5000;
