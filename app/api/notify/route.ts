import { adminDeps, notifyNewBook, pushEnabled } from "@/lib/server/push";

/** POST /api/notify  Authorization: Bearer <Firebase ID 토큰>  { familyId, childName, title, exceptToken? } */
export async function POST(request: Request) {
  if (!pushEnabled()) return Response.json({ sent: 0, disabled: true });
  const idToken = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!idToken) return Response.json({ error: "로그인이 필요해요." }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "잘못된 요청이에요." }, { status: 400 });
  }
  const { familyId, childName, title, exceptToken } = body;
  if (typeof familyId !== "string" || !/^[A-Za-z0-9]{10,128}$/.test(familyId) || typeof title !== "string" || typeof childName !== "string") {
    return Response.json({ error: "잘못된 요청이에요." }, { status: 400 });
  }
  try {
    return Response.json(
      await notifyNewBook(adminDeps(), {
        idToken,
        familyId,
        childName,
        title,
        exceptToken: typeof exceptToken === "string" ? exceptToken : null,
      }),
    );
  } catch (err) {
    const notMember = err instanceof Error && err.message === "not-member";
    if (!notMember) console.error(err);
    return Response.json({ error: notMember ? "가족 구성원이 아니에요." : "알림을 보내지 못했어요." }, { status: notMember ? 403 : 500 });
  }
}
