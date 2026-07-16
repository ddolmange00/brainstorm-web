/** 서버/클라이언트 타임존 불일치를 피하려 항상 한국 시간(KST)으로 고정 포맷. */
export function formatKST(iso: string): string {
  try {
    return new Date(iso).toLocaleString("ko-KR", {
      timeZone: "Asia/Seoul",
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return "";
  }
}
