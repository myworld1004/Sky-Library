import { aiEnabled, readCover } from "@/lib/server/ai";
import { searchBooks } from "@/lib/server/books";
import { errorResponse } from "@/lib/server/http";

const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
type MediaType = (typeof MEDIA_TYPES)[number];
const MAX_BASE64_LENGTH = 6_000_000; // 약 4.5MB. 앱은 1024px JPEG(수백 KB)로 줄여 보낸다

/** POST /api/recognize  { image: base64, mediaType } → 표지에서 읽은 글자 + 후보 책 */
export async function POST(request: Request) {
  if (!aiEnabled()) {
    return Response.json({ error: "표지 인식(AI)이 꺼져 있어요." }, { status: 501 });
  }
  let body: { image?: unknown; mediaType?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "잘못된 요청이에요." }, { status: 400 });
  }
  const { image, mediaType } = body;
  if (typeof image !== "string" || !image || image.length > MAX_BASE64_LENGTH) {
    return Response.json({ error: "사진이 없거나 너무 커요." }, { status: 400 });
  }
  if (!MEDIA_TYPES.includes(mediaType as MediaType)) {
    return Response.json({ error: "지원하지 않는 사진 형식이에요." }, { status: 400 });
  }

  try {
    const reading = await readCover(image, mediaType as MediaType);
    if (!reading.is_book_cover || !reading.title) {
      return Response.json({ reading, books: [] });
    }
    const books = await searchBooks(reading.title, reading.authors[0]).catch(() => []);
    return Response.json({ reading, books });
  } catch (err) {
    return errorResponse(err);
  }
}
