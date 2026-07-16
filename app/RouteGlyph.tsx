// 시그니처 모티프: 아이디어가 허브를 잇는 물류 경로.
// 마인드맵(노드-엣지) = 물류 네트워크(허브-경로)의 동형성을 한 눈에 담는다.
export default function RouteGlyph({
  className,
  width = 52,
}: {
  className?: string;
  width?: number;
}) {
  const height = (width * 20) / 52;
  return (
    <svg
      className={className}
      width={width}
      height={height}
      viewBox="0 0 52 20"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M6 14 C 16 14, 16 6, 26 6 S 36 14, 46 14"
        stroke="var(--accent)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="6" cy="14" r="3.4" fill="var(--surface)" stroke="var(--text)" strokeWidth="2" />
      <circle cx="26" cy="6" r="3.6" fill="var(--accent)" stroke="var(--surface)" strokeWidth="1.5" />
      <circle cx="46" cy="14" r="3.4" fill="var(--surface)" stroke="var(--text)" strokeWidth="2" />
    </svg>
  );
}
