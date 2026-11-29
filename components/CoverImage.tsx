"use client";

import { useEffect, useRef } from "react";

/** 아이가 찍은 사진(Blob)을 먼저, 없으면 공식 표지, 그것도 없으면 제목 카드 */
export function CoverImage({
  blob,
  url,
  title,
  className = "",
}: {
  blob: Blob | null;
  url: string | null;
  title: string;
  className?: string;
}) {
  const imgRef = useRef<HTMLImageElement>(null);

  // Blob URL 은 화면에 있는 동안만 만들고, 사라지면 바로 해제한다
  useEffect(() => {
    const img = imgRef.current;
    if (!blob || !img) return;
    const objectUrl = URL.createObjectURL(blob);
    img.src = objectUrl;
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);

  const imgClass = `h-full w-full object-cover ${className}`;
  /* eslint-disable @next/next/no-img-element -- Blob URL·외부 표지는 next/image 최적화 대상이 아님 */
  if (blob) return <img ref={imgRef} alt={`${title} 표지`} className={imgClass} />;
  if (url) return <img src={url} alt={`${title} 표지`} className={imgClass} />;
  /* eslint-enable @next/next/no-img-element */
  return (
    <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br from-sky-main to-sky-deep p-2 text-center text-sm font-bold text-white ${className}`}>
      {title}
    </div>
  );
}
