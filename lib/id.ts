// secure-context(HTTPS/localhost) 밖(평문 http LAN 공유 등)에서도 동작하는 id 생성.
// crypto.randomUUID 는 secure context 전용이라 폴백을 둔다.
export function newId(): string {
  const c = typeof crypto !== "undefined" ? crypto : undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();

  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === "function") {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant
  const h = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"));
  return `${h.slice(0, 4).join("")}-${h.slice(4, 6).join("")}-${h.slice(6, 8).join("")}-${h
    .slice(8, 10)
    .join("")}-${h.slice(10, 16).join("")}`;
}

// 보드 id 검증 — 파일 모드의 객체-키 프로토타입 오염(__proto__ 등)과 이상 경로 차단.
const DANGEROUS = new Set(["__proto__", "constructor", "prototype"]);
export function isValidBoardId(id: unknown): id is string {
  return (
    typeof id === "string" &&
    /^[A-Za-z0-9_-]{1,64}$/.test(id) &&
    !DANGEROUS.has(id)
  );
}
