import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

/**
 * Claude 로 표지 읽기·줄거리 요약. ANTHROPIC_API_KEY 가 없으면 aiEnabled() = false 이고
 * 앱은 바코드·제목 검색·직접 입력으로 동작한다.
 */

const MODEL = "claude-opus-5-5";

export function aiEnabled(): boolean {
  return !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

let client: Anthropic | null = null;
function getClient() {
  if (!client) client = new Anthropic();
  return client;
}

export class AiRefusalError extends Error {}

const CoverSchema = z.object({
  is_book_cover: z.boolean().describe("사진이 책 표지(앞표지)인지"),
  title: z.string().describe("표지에 적힌 책 제목. 부제는 빼고, 읽을 수 없으면 빈 문자열"),
  authors: z.array(z.string()).describe("표지에 적힌 지은이·그린이 이름. 없으면 빈 배열"),
  publisher: z.string().describe("표지에 보이는 출판사 이름. 없으면 빈 문자열"),
});
export type CoverReading = z.infer<typeof CoverSchema>;

const COVER_PROMPT = `아이가 휴대폰으로 찍은 어린이 책 표지 사진입니다.
표지에 실제로 적힌 글자만 읽어서 제목, 지은이(글·그림), 출판사를 알려주세요.
- 그림 속 장식 글자보다 가장 크게 쓰인 제목을 고르세요.
- "글", "그림", "지음", "옮김" 같은 말은 빼고 이름만 적으세요.
- 보이지 않는 정보는 추측하지 말고 비워두세요.`;

export async function readCover(imageBase64: string, mediaType: "image/jpeg" | "image/png" | "image/webp") {
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(CoverSchema) },
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: imageBase64 } },
          { type: "text", text: COVER_PROMPT },
        ],
      },
    ],
  });
  if (response.stop_reason === "refusal") throw new AiRefusalError("표지를 읽지 못했어요.");
  if (!response.parsed_output) throw new Error("표지 인식 결과를 해석하지 못했어요.");
  return response.parsed_output;
}

const SummarySchema = z.object({
  summary: z.string().describe("초등 저학년이 읽기 쉬운 2~3문장 줄거리"),
});

export async function kidSummary(book: { title: string; authors: string[]; description: string }) {
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(SummarySchema) },
    messages: [
      {
        role: "user",
        content: `아래 책 소개를 바탕으로 7~10살 아이가 읽을 줄거리를 2~3문장으로 써주세요.
쉬운 낱말로, 결말은 밝히지 말고, 소개에 없는 내용은 지어내지 마세요.

제목: ${book.title}
지은이: ${book.authors.join(", ") || "모름"}
소개:
${book.description}`,
      },
    ],
  });
  if (response.stop_reason === "refusal") throw new AiRefusalError("줄거리를 만들지 못했어요.");
  const summary = response.parsed_output?.summary?.trim();
  if (!summary) throw new Error("줄거리 결과를 해석하지 못했어요.");
  return summary;
}
