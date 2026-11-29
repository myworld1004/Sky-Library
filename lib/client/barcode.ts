import { toIsbn13 } from "../isbn";

interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<DetectedBarcode[]>;
}
type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;

/** 사진에서 책 바코드(ISBN, EAN-13)를 찾는다. 못 찾으면 null */
export async function findIsbnInImage(image: Blob): Promise<string | null> {
  // 1) 브라우저 내장 BarcodeDetector (안드로이드 크롬 등) — 빠름
  const Native = (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  if (Native) {
    try {
      const bitmap = await createImageBitmap(image);
      const codes = await new Native({ formats: ["ean_13"] }).detect(bitmap);
      bitmap.close();
      for (const c of codes) {
        const isbn = toIsbn13(c.rawValue);
        if (isbn) return isbn;
      }
    } catch {
      // 아래 ZXing 으로 넘어감
    }
  }

  // 2) ZXing (아이폰 사파리 등 내장 기능이 없는 브라우저)
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
    import("@zxing/browser"),
    import("@zxing/library"),
  ]);
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  const reader = new BrowserMultiFormatReader(hints);
  const url = URL.createObjectURL(image);
  try {
    const result = await reader.decodeFromImageUrl(url);
    return toIsbn13(result.getText());
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
