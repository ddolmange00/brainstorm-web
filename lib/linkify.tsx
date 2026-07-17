import type { ReactNode } from "react";

const URL_RE = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;
const TRAILING = /[.,);\]!?:]+$/;

// 텍스트 안의 URL 을 클릭 가능한 링크로 렌더(그 외는 일반 텍스트). React 가 텍스트를 이스케이프하므로 XSS 안전.
export function linkify(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  URL_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = URL_RE.exec(text)) !== null) {
    let url = m[0];
    // 문장 부호가 URL 뒤에 붙은 경우 링크에서 제외.
    const trail = url.match(TRAILING);
    const trailing = trail ? trail[0] : "";
    if (trailing) url = url.slice(0, -trailing.length);
    if (m.index > last) out.push(text.slice(last, m.index));
    const href = /^www\./i.test(url) ? `https://${url}` : url;
    out.push(
      <a
        key={key++}
        href={href}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="mind-link nodrag"
        onClick={(e) => e.stopPropagation()}
      >
        {url}
      </a>,
    );
    last = m.index + url.length; // trailing 은 다음 텍스트 조각으로
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
