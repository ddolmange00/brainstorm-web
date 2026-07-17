"use client";

import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  useInternalNode,
  useReactFlow,
  type EdgeProps,
} from "@xyflow/react";
import { getEdgeParams } from "./floating-edge-utils";

// 노드 경계의 마주보는 지점을 잇는 부드러운 베지어 곡선. 드래그 시 가까운 면으로 재연결돼 덜 꼬인다.
// 선택 시 중앙에 삭제(×) 버튼 표시.
export default function FloatingEdge({ id, source, target, markerEnd, style, selected }: EdgeProps) {
  const rf = useReactFlow();
  const sourceNode = useInternalNode(source);
  const targetNode = useInternalNode(target);
  if (!sourceNode || !targetNode) return null;

  const { sx, sy, tx, ty, sourcePos, targetPos } = getEdgeParams(sourceNode, targetNode);
  const [path, labelX, labelY] = getBezierPath({
    sourceX: sx,
    sourceY: sy,
    sourcePosition: sourcePos,
    targetX: tx,
    targetY: ty,
    targetPosition: targetPos,
    curvature: 0.35,
  });

  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} style={style} interactionWidth={24} />
      {selected && (
        <EdgeLabelRenderer>
          <button
            type="button"
            className="edge-delete nodrag nopan"
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
            title="가지 삭제"
            aria-label="가지 삭제"
            onClick={(e) => {
              e.stopPropagation();
              rf.deleteElements({ edges: [{ id }] });
            }}
          >
            ×
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
