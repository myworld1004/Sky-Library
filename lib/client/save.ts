/**
 * 파일 저장. 휴대폰에서는 공유 창(카톡·구글 드라이브·파일 저장)을 먼저 띄우고,
 * 안 되면 브라우저 다운로드로 저장한다.
 */
export async function saveFile(name: string, content: string, type: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([content], name, { type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return "cancelled";
      // 공유가 막히면 아래 다운로드로
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}
