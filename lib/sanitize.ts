import DOMPurify from "dompurify";

// 공유 리치텍스트(포스트잇 html)를 렌더/저장 전에 살균. 클라이언트 전용(window 필요).
let hooked = false;
function ensureHook() {
  if (hooked || typeof window === "undefined") return;
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName === "A") {
      node.setAttribute("target", "_blank");
      node.setAttribute("rel", "noopener noreferrer nofollow");
    }
  });
  hooked = true;
}

export function sanitizeNoteHtml(html: string): string {
  if (typeof window === "undefined") return ""; // SSR: 비우고 마운트 후 클라이언트에서 주입
  ensureHook();
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ["b", "strong", "i", "em", "u", "span", "br", "div", "p", "a", "font", "ul", "ol", "li"],
    ALLOWED_ATTR: ["style", "href", "target", "rel", "color", "class"],
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|tel:)/i,
    FORBID_TAGS: ["script", "style", "iframe", "object", "embed", "link", "meta"],
    FORBID_ATTR: ["onerror", "onload", "onclick"],
  });
}
