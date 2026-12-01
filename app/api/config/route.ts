import { connection } from "next/server";
import { aiEnabled } from "@/lib/server/ai";
import { bookSourceName, isbnLookupEnabled } from "@/lib/server/books";

/** 화면이 어떤 기능을 켤지 정하는 서버 설정 (키 값은 절대 내보내지 않음) */
export async function GET() {
  await connection(); // 빌드 시점이 아니라 요청 시점의 환경 변수를 읽도록
  return Response.json({ ai: aiEnabled(), bookSource: bookSourceName(), isbnLookup: isbnLookupEnabled() });
}
