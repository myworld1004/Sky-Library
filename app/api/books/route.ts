import type { NextRequest } from "next/server";
import { findByIsbn, searchBooks } from "@/lib/server/books";
import { errorResponse } from "@/lib/server/http";

/** GET /api/books?isbn=… 또는 /api/books?q=제목&author=작가 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const isbn = params.get("isbn");
  const q = params.get("q");
  try {
    if (isbn) return Response.json({ books: await findByIsbn(isbn) });
    if (q) return Response.json({ books: await searchBooks(q, params.get("author") ?? undefined) });
    return Response.json({ error: "isbn 또는 q 가 필요해요." }, { status: 400 });
  } catch (err) {
    return errorResponse(err);
  }
}
