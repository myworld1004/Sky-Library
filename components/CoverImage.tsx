/** 아이가 찍은 사진을 먼저, 없으면 공식 표지, 그것도 없으면 제목 카드 */
export function CoverImage({
  photo,
  url,
  title,
  className = "",
}: {
  photo: string | null;
  url: string | null;
  title: string;
  className?: string;
}) {
  const src = photo ?? url;
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- data URL·외부 표지는 next/image 최적화 대상이 아님
    return <img src={src} alt={`${title} 표지`} className={`h-full w-full object-cover ${className}`} />;
  }
  return (
    <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br from-sky-main to-sky-deep p-2 text-center text-sm font-bold text-white ${className}`}>
      {title}
    </div>
  );
}
