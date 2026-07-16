import { Position, type InternalNode } from "@xyflow/react";

// 두 노드의 "마주보는 면"에서 엣지가 출발/도착하도록 경계 교차점을 계산한다.
// (React Flow 공식 floating-edges 예제 기반) — 노드를 어디로 옮겨도 가까운 면끼리 이어져 꼬임이 줄어든다.

function center(node: InternalNode) {
  const w = node.measured.width ?? 0;
  const h = node.measured.height ?? 0;
  return { x: node.internals.positionAbsolute.x + w / 2, y: node.internals.positionAbsolute.y + h / 2, w, h };
}

function intersection(node: InternalNode, other: InternalNode) {
  const { x: x2, y: y2, w, h } = center(node);
  const halfW = w / 2;
  const halfH = h / 2;
  const { x: x1, y: y1 } = center(other);

  const xx1 = (x1 - x2) / (2 * halfW) - (y1 - y2) / (2 * halfH);
  const yy1 = (x1 - x2) / (2 * halfW) + (y1 - y2) / (2 * halfH);
  const a = 1 / (Math.abs(xx1) + Math.abs(yy1) || 1);
  const xx3 = a * xx1;
  const yy3 = a * yy1;
  return { x: halfW * (xx3 + yy3) + x2, y: halfH * (-xx3 + yy3) + y2 };
}

function edgePosition(node: InternalNode, point: { x: number; y: number }): Position {
  const nx = node.internals.positionAbsolute.x;
  const ny = node.internals.positionAbsolute.y;
  const w = node.measured.width ?? 0;
  const h = node.measured.height ?? 0;
  const px = Math.round(point.x);
  const py = Math.round(point.y);
  if (px <= Math.round(nx) + 1) return Position.Left;
  if (px >= Math.round(nx + w) - 1) return Position.Right;
  if (py <= Math.round(ny) + 1) return Position.Top;
  if (py >= Math.round(ny + h) - 1) return Position.Bottom;
  return Position.Top;
}

export function getEdgeParams(source: InternalNode, target: InternalNode) {
  const sp = intersection(source, target);
  const tp = intersection(target, source);
  return {
    sx: sp.x,
    sy: sp.y,
    tx: tp.x,
    ty: tp.y,
    sourcePos: edgePosition(source, sp),
    targetPos: edgePosition(target, tp),
  };
}
