import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { AiRefusalError } from "./ai";

/** 서버 오류를 아이·부모가 이해할 수 있는 메시지로 바꿔 JSON 응답으로 돌려준다 */
export function errorResponse(err: unknown): Response {
  console.error(err);
  if (err instanceof AiRefusalError) return Response.json({ error: err.message }, { status: 422 });
  if (err instanceof Anthropic.AuthenticationError) {
    return Response.json({ error: "AI 키 설정을 확인해주세요." }, { status: 502 });
  }
  if (err instanceof Anthropic.RateLimitError) {
    return Response.json({ error: "AI가 잠깐 바빠요. 조금 뒤에 다시 해주세요." }, { status: 503 });
  }
  if (err instanceof Anthropic.APIError) {
    return Response.json({ error: "AI 서버에 문제가 있어요. 다시 해주세요." }, { status: 502 });
  }
  return Response.json(
    { error: err instanceof Error ? err.message : "알 수 없는 오류가 생겼어요." },
    { status: 502 },
  );
}
