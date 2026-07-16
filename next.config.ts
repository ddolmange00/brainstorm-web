import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 개발 모드 좌하단 'N' 표시기 숨김(운영 빌드에는 원래 없음).
  devIndicators: false,
};

export default nextConfig;
