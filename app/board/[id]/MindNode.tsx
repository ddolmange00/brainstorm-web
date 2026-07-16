"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import {
  Handle,
  NodeToolbar,
  Position,
  useReactFlow,
  useStore,
  type NodeProps,
} from "@xyflow/react";
import type { MindNodeData } from "@/lib/types";
import { getDescendantIds } from "@/lib/graph";
import { newId } from "@/lib/id";

const MIN_SCALE = 0.8;
const MAX_SCALE = 2.4;
const STEP = 0.15;

export default function MindNode({ id, data, selected }: NodeProps) {
  const d = data as MindNodeData;
  const rf = useReactFlow();
  const taRef = useRef<HTMLTextAreaElement>(null);

  // 그래프 변화에 반응하는 자동 크기: 루트(부모 없음)·가지 많은 허브는 크게.
  const childCount = useStore((s) => s.edges.reduce((n, e) => (e.source === id ? n + 1 : n), 0));
  const hasParent = useStore((s) => s.edges.some((e) => e.target === id));
  const autoScale = !hasParent ? 1.3 : childCount >= 3 ? 1.16 : childCount >= 1 ? 1.06 : 1;
  const scale = typeof d.scale === "number" ? d.scale : autoScale;

  // 편집 시작 시 텍스트영역에 포커스 + 커서를 끝으로.
  useEffect(() => {
    if (d.editing && taRef.current) {
      const el = taRef.current;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }, [d.editing]);

  const startEdit = () => rf.updateNodeData(id, { editing: true });
  const finishEdit = () => rf.updateNodeData(id, { editing: false });

  function resize(delta: number) {
    const cur = typeof d.scale === "number" ? d.scale : scale;
    const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round((cur + delta) * 100) / 100));
    rf.updateNodeData(id, { scale: next });
  }

  function addChild() {
    const parent = rf.getNode(id);
    if (!parent) return;
    // 형제 배치를 엣지 개수가 아니라 실제 형제 x좌표 기준으로 계산(삭제 후 재추가 시 겹침 방지).
    const siblingXs = rf
      .getEdges()
      .filter((e) => e.source === id)
      .map((e) => rf.getNode(e.target)?.position.x)
      .filter((x): x is number => typeof x === "number");
    const x = siblingXs.length ? Math.max(...siblingXs) + 240 : parent.position.x - 20;
    const childId = newId();
    rf.addNodes({
      id: childId,
      type: "mind",
      position: { x, y: parent.position.y + 170 },
      data: { text: "", editing: true } satisfies MindNodeData,
      selected: true,
    });
    rf.addEdges({ id: `e-${id}-${childId}`, source: id, target: childId });
    rf.updateNode(id, { selected: false }); // 부모 툴바 숨김 → 자식 편집으로 이동
  }

  function remove() {
    const descendants = getDescendantIds(id, rf.getEdges());
    if (
      descendants.length &&
      !window.confirm(
        `이 덩어리에 이어진 하위 가지 ${descendants.length}개도 함께 삭제됩니다. 계속할까요?`,
      )
    ) {
      return;
    }
    rf.deleteElements({ nodes: [id, ...descendants].map((n) => ({ id: n })) });
  }

  return (
    <>
      <NodeToolbar
        isVisible={!!selected && !d.editing}
        position={Position.Top}
        offset={10}
        className="mind-toolbar"
      >
        <button type="button" className="mind-btn" onClick={startEdit}>
          수정
        </button>
        <button type="button" className="mind-btn mind-btn--accent" onClick={addChild}>
          ＋ 가지 추가
        </button>
        <button type="button" className="mind-btn mind-btn--danger" onClick={remove}>
          삭제
        </button>
        <span className="mind-div" aria-hidden="true" />
        <button
          type="button"
          className="mind-btn mind-btn--icon"
          title="크기 줄이기"
          aria-label="크기 줄이기"
          onClick={() => resize(-STEP)}
          disabled={scale <= MIN_SCALE + 0.001}
        >
          A<span className="mind-btn__sub">−</span>
        </button>
        <button
          type="button"
          className="mind-btn mind-btn--icon"
          title="크기 키우기"
          aria-label="크기 키우기"
          onClick={() => resize(STEP)}
          disabled={scale >= MAX_SCALE - 0.001}
        >
          A<span className="mind-btn__sup">＋</span>
        </button>
      </NodeToolbar>

      <Handle type="target" position={Position.Top} className="mind-handle" isConnectable={false} />

      <div
        className={`mind-card ${selected ? "is-selected" : ""} ${d.editing ? "is-editing" : ""}`}
        style={{ "--ns": scale } as CSSProperties}
        onDoubleClick={startEdit}
      >
        {d.editing ? (
          <textarea
            ref={taRef}
            className="mind-textarea nodrag nowheel"
            value={d.text}
            placeholder="내용을 입력하세요…  (Enter 완료 · Shift+Enter 줄바꿈)"
            onChange={(e) => rf.updateNodeData(id, { text: e.target.value })}
            onBlur={finishEdit}
            onKeyDown={(e) => {
              e.stopPropagation(); // React Flow 단축키(삭제 등) 가로채기 방지
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                finishEdit();
              } else if (e.key === "Escape") {
                e.preventDefault();
                finishEdit();
              }
            }}
          />
        ) : (
          <div className={`mind-text ${d.text ? "" : "is-placeholder"}`}>
            {d.text || "클릭 → 수정 으로 내용 입력"}
          </div>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className="mind-handle"
        isConnectable={false}
      />
    </>
  );
}
