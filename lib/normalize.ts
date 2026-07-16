import type { SerializedEdge, SerializedNode } from "./types";

const MAX_TEXT = 4000;
const MAX_NODES = 2000;
const MAX_EDGES = 4000;

// 라우트에서 초과 페이로드를 조용히 절단하지 않고 거부하기 위한 공개 한도.
export const LIMITS = { nodes: MAX_NODES, edges: MAX_EDGES, textPerNode: MAX_TEXT } as const;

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
