# Sky Library ☁️📚

아이의 독서를 기록하는 웹앱이에요. 다 읽은 책의 표지를 찍고 책 정보를 적으면 표지가 책장에 쌓여요. 아이 폰과 엄마 폰에서 같은 책장이 보이고, 부모가 인정한 책이 **50권 쌓일 때마다 5,000포인트**를 받아요.

## MVP 기능

| 기능 | 내용 |
| --- | --- |
| 가족 계정 | 가족마다 자기 이메일로 로그인. 처음 만든 사람이 **초대 코드(7일 유효)**를 보내면 다른 가족이 같은 책장에 참여 → **모두 같은 책장을 실시간으로 봄** |
| 구성원 관리 | 부모 메뉴 → 가족 구성원: 목록, 초대 보내기(카톡·문자 공유), 내보내기, 나가기. 누가 인정·사용했는지 기록 |
| 책 추가 | 앞표지 사진 찍기 → 제목·지은이·출판사·출판일·줄거리 직접 적기 → 별점·한 줄 감상 |
| 내 책장 | 표지 격자, 진행 막대(다음 보상까지 남은 권수), 검색·필터·정렬, 상세·수정·삭제 |
| 부모 메뉴 (PIN 4자리) | 읽음 인정/인정 안 함, 포인트 사용(가족 보상 교환), 보상 규칙, 아이 프로필, PIN 변경, 로그아웃. 10분 뒤 자동 잠금 |
| 보상 | 인정된 책 50권마다 5,000P 자동 지급, 축하 화면·배지. 같은 구간은 두 번 지급하지 않음 |
| 권수 규칙 | 같은 책(제목+지은이)을 다시 읽으면 기록만 남고 권수 제외 |
| 오프라인 | 인터넷이 끊겨도 폰에 저장했다가 연결되면 자동으로 올림 (읽음 인정·포인트 사용은 연결 필요) |

> 표지 AI 인식·바코드·도서 검색 자동 입력은 지금은 꺼 두었어요. 서버 코드(`app/api`, `lib/server`, `lib/client/barcode.ts`)는 남아 있고, 화면 연결은 git 기록(커밋 “Add Sky Library MVP”)의 `app/add/page.tsx`에 있어요.

## Firebase 준비 (처음 한 번)

1. [Firebase 콘솔](https://console.firebase.google.com)에서 프로젝트 만들기 (Google 애널리틱스는 꺼도 돼요)
2. **빌드 → Authentication → 시작하기 → 이메일/비밀번호** 사용 설정
3. **빌드 → Firestore Database → 데이터베이스 만들기** → 위치 `asia-northeast3 (서울)` → 프로덕션 모드
4. Firestore **규칙** 탭에 이 저장소의 `firestore.rules` 내용을 붙여넣고 게시
5. **프로젝트 설정 → 내 앱 → 웹(</>)** 앱 추가 → 값을 `lib/firebase.ts` 기본값(또는 `.env.local`)에 적기 — 현재 `sky-library-199b7` 연결됨
6. 배포 후 **Authentication → 설정 → 승인된 도메인**에 배포 주소 추가

무료 요금제(Spark)로 충분해요. 표지 사진은 약 30~50KB로 줄여 기록과 함께 저장해요.

## 실행

```bash
npm install
cp .env.example .env.local   # Firebase 값 채우기
npm run dev                  # http://localhost:3000
```

휴대폰에서는 배포한 주소로 접속한 뒤 **공유 → 홈 화면에 추가**하면 앱처럼 열려요.

## 테스트

```bash
npm run test:firebase   # Firebase 에뮬레이터에서 저장·인정·보상·포인트·보안 규칙까지 (Java 필요)
npm test                # 에뮬레이터 없이 되는 테스트만
npm run lint
npm run build
```

## 구조

```
app/
  page.tsx            내 책장
  add/page.tsx        책 추가 (촬영 → 인식 → 확인)
  points/page.tsx     포인트·배지·내역
  parent/page.tsx     부모 메뉴
  api/books           도서 조회 (카카오 → Google Books)
  api/recognize       표지 AI 인식 + 후보 검색
  api/summarize       아이 눈높이 줄거리
components/           화면 부품
lib/
  rewards.ts          보상 규칙 (순수 함수)
  repo.ts             Firestore 저장·인정·포인트 처리 (트랜잭션)
  hooks.ts            실시간 구독
  firebase.ts         Firebase 초기화
  server/             도서 API·Claude 호출 (서버 전용)
  client/             사진 줄이기·바코드 인식·API 호출
```

## 알아둘 점

- 두 폰에서 같은 책을 동시에 인정해도 한 번만 처리돼요 (트랜잭션).
- 가족 구성원이 아닌 계정은 기록을 읽거나 쓸 수 없고, 초대 코드 없이는 구성원이 될 수 없어요 (`firestore.rules`). **규칙을 바꾸면 Firebase 콘솔 → Firestore → 규칙에 다시 붙여넣고 게시해야 해요.**
- 포인트는 가족 안의 약속용이에요. 실제 돈이나 결제와는 연결되지 않아요.
- 인정된 책을 지우면 권수는 줄지만, 이미 받은 포인트와 구간은 그대로예요.
