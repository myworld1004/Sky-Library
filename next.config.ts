import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // 개발 중 화면 왼쪽 아래 배지가 하단 탭을 가려서 끔 (오류 화면은 그대로 뜸)
  devIndicators: false,
  // 모든 화면이 로그인 확인 뒤 브라우저에서 그려져서, 서버 미리 그리기 검증은 직접 표시한 곳만 한다
  experimental: { instantInsights: { validationLevel: "manual-warning" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
