import type { SerializedEdge } from "./types";

type EdgeLike = Pick<SerializedEdge, "source" | "target">;

/**
 * 주어진 노드의 모든 하위(자손) 노드 id 를 반환한다.
 * 가지 삭제 시 이어진 하위 가지 전체를 함께 지우기 위해 사용.
 */
export function getDescendantIds(nodeId: string, edges: EdgeLike[]): string[] {
  const childrenOf = new Map<string, string[]>();
  for (const e of edges) {
    const arr = childrenOf.get(e.source);
    if (arr) arr.push(e.target);
    else childrenOf.set(e.source, [e.target]);
  }

  const result: string[] = [];
  const seen = new Set<string>([nodeId]); // 자기 자신 + 순환 방지
  const stack = [...(childrenOf.get(nodeId) ?? [])];
  while (stack.length) {
    const cur = stack.pop()!;
    if (seen.has(cur)) continue;
    seen.add(cur);
    result.push(cur);
    for (const c of childrenOf.get(cur) ?? []) {
      if (!seen.has(c)) stack.push(c);
    }
  }
  return result;
}
