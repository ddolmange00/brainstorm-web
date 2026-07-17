import type { NoteColor, SerializedEdge, SerializedNode, SerializedNote } from "./types";

const MAX_TEXT = 4000;
const MAX_NODES = 2000;
const MAX_EDGES = 4000;
const MAX_NOTES = 500;
const MAX_NOTE_HTML = 20000;

// 라우트에서 초과 페이로드를 조용히 절단하지 않고 거부하기 위한 공개 한도.
export const LIMITS = {
  nodes: MAX_NODES,
  edges: MAX_EDGES,
  notes: MAX_NOTES,
  textPerNode: MAX_TEXT,
} as const;

const NOTE_COLORS: readonly NoteColor[] = ["yellow", "pink", "blue", "green", "gray"];

function clamp(v: unknown, lo: number, hi: number, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
}

// 서버측 coarse 방어(정밀 살균은 클라이언트 렌더에서 DOMPurify). script/이벤트핸들러/위험 URL 스킴 제거.
function coarseStrip(html: string): string {
  return html
    .slice(0, MAX_NOTE_HTML)
    .replace(/<\s*script[\s\S]*?<\s*\/\s*script\s*>/gi, "")
    .replace(/<\s*(iframe|object|embed|link|meta|style)[^>]*>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*("|')?\s*javascript:[^"'>]*/gi, "");
}

function num(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}

/** 클라이언트에서 온 노드 배열을 저장 가능한 최소 스키마로 정규화(방어적). */
export function normalizeNodes(input: unknown): SerializedNode[] {
  if (!Array.isArray(input)) return [];
  const out: SerializedNode[] = [];
  for (const raw of input.slice(0, MAX_NODES)) {
    if (!raw || typeof raw !== "object") continue;
    const n = raw as Record<string, unknown>;
    if (typeof n.id !== "string") continue;
    const pos = (n.position ?? {}) as Record<string, unknown>;
    const data = (n.data ?? {}) as Record<string, unknown>;
    const scale =
      typeof data.scale === "number" && Number.isFinite(data.scale)
        ? Math.min(3, Math.max(0.5, data.scale))
        : undefined;
    out.push({
      id: n.id,
      type: "mind",
      position: { x: num(pos.x), y: num(pos.y) },
      data: scale != null ? { text: str(data.text, MAX_TEXT), scale } : { text: str(data.text, MAX_TEXT) },
    });
  }
  return out;
}

/** 유효한 노드만 잇는 엣지로 정규화(고아 엣지 제거). */
export function normalizeEdges(input: unknown, nodes: SerializedNode[]): SerializedEdge[] {
  if (!Array.isArray(input)) return [];
  const ids = new Set(nodes.map((n) => n.id));
  const out: SerializedEdge[] = [];
  const seen = new Set<string>();
  for (const raw of input.slice(0, MAX_EDGES)) {
    if (!raw || typeof raw !== "object") continue;
    const e = raw as Record<string, unknown>;
    if (typeof e.source !== "string" || typeof e.target !== "string") continue;
    if (!ids.has(e.source) || !ids.has(e.target)) continue;
    const id = typeof e.id === "string" ? e.id : `e-${e.source}-${e.target}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, source: e.source, target: e.target });
  }
  return out;
}

/** 포스트잇 정규화 — 구조 검증 + 색상/투명도/크기 클램프 + html coarse 스트립. */
export function normalizeNotes(input: unknown): SerializedNote[] {
  if (!Array.isArray(input)) return [];
  const out: SerializedNote[] = [];
  for (const raw of input.slice(0, MAX_NOTES)) {
    if (!raw || typeof raw !== "object") continue;
    const n = raw as Record<string, unknown>;
    if (typeof n.id !== "string") continue;
    const pos = (n.position ?? {}) as Record<string, unknown>;
    const data = (n.data ?? {}) as Record<string, unknown>;
    const color = (NOTE_COLORS as readonly string[]).includes(data.color as string)
      ? (data.color as NoteColor)
      : "yellow";
    out.push({
      id: n.id,
      type: "note",
      position: { x: num(pos.x), y: num(pos.y) },
      data: {
        html: coarseStrip(typeof data.html === "string" ? data.html : ""),
        color,
        opacity: clamp(data.opacity, 0.4, 1, 1),
        w: clamp(data.w, 120, 800, 190),
        h: clamp(data.h, 120, 800, 190),
      },
    });
  }
  return out;
}
