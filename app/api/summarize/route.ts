import { aiEnabled, kidSummary } from "@/lib/server/ai";
import { errorResponse } from "@/lib/server/http";

/** POST /api/summarize { title, authors, description } → { summary } (아이 눈높이 2~3문장) */
export async function POST(request: Request) {
  if (!aiEnabled()) return Response.json({ error: "AI 요약이 꺼져 있어요." }, { status: 501 });
  let body: { title?: unknown; authors?: unknown; description?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "잘못된 요청이에요." }, { status: 400 });
  }
  const title = typeof body.title === "string" ? body.title.slice(0, 300) : "";
  const description = typeof body.description === "string" ? body.description.slice(0, 5000) : "";
  const authors = Array.isArray(body.authors)
    ? body.authors.filter((a): a is string => typeof a === "string").slice(0, 10)
    : [];
  if (!title || description.length < 20) {
    return Response.json({ error: "요약할 소개글이 부족해요." }, { status: 400 });
  }
  try {
    return Response.json({ summary: await kidSummary({ title, authors, description }) });
  } catch (err) {
    return errorResponse(err);
  }
}
