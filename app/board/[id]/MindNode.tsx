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
import { linkify } from "@/lib/linkify";
import { useConnect } from "./connect-context";

const MIN_SCALE = 0.8;
const MAX_SCALE = 2.4;
const STEP = 0.15;

export default function MindNode({ id, data, selected }: NodeProps) {
  const d = data as MindNodeData;
  const rf = useReactFlow();
  const taRef = useRef<HTMLTextAreaElement>(null);
  // 연속 리사이즈 시 우측 모서리 X + 세로 중심 Y 를 고정하기 위한 앵커.
  const anchorRef = useRef<{ rightX: number; centerY: number; baseW: number; baseH: number } | null>(
    null,
  );
  const anchorTimer = useRef<number | null>(null);
  const { connectingFrom, startConnect, markDirty } = useConnect();

  // 그래프 변화에 반응하는 자동 크기: 루트(부모 없음)·가지 많은 허브는 크게.
  const childCount = useStore((s) => s.edges.reduce((n, e) => (e.source === id ? n + 1 : n), 0));
  const hasParent = useStore((s) => s.edges.some((e) => e.target === id));
  const autoScale = !hasParent ? 1.3 : childCount >= 3 ? 1.16 : childCount >= 1 ? 1.06 : 1;
  const scale = typeof d.scale === "number" ? d.scale : autoScale;

  const isConnectSource = connectingFrom === id;
  const isConnectTarget = connectingFrom != null && connectingFrom !== id;

  useEffect(() => {
    if (d.editing && taRef.current) {
      const el = taRef.current;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }, [d.editing]);

  useEffect(
    () => () => {
      if (anchorTimer.current) window.clearTimeout(anchorTimer.current);
    },
    [],
  );

  const startEdit = () => rf.updateNodeData(id, { editing: true });
  const finishEdit = () => rf.updateNodeData(id, { editing: false });

  // 크기 조절: 우측 모서리 + 세로 중심을 고정 → 오른쪽·세로중앙 버튼은 제자리, 노드는 왼쪽으로 대칭 확장.
  // 모든 치수가 배율(--ns)에 비례(max-width 도 배율로 커져 줄바꿈 불변) → 추정만으로 정확.
  function resize(delta: number) {
    const node = rf.getNode(id);
    if (!node) return;
    const storeScale = (node.data as MindNodeData)?.scale;
    const oldScale = typeof storeScale === "number" ? storeScale : autoScale;
    const newScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round((oldScale + delta) * 100) / 100));
    if (newScale === oldScale) return;

    if (!anchorRef.current) {
      const w = node.measured?.width ?? 0;
      const h = node.measured?.height ?? 0;
      anchorRef.current = {
        rightX: node.position.x + w,
        centerY: node.position.y + h / 2,
        baseW: oldScale > 0 ? w / oldScale : w,
        baseH: oldScale > 0 ? h / oldScale : h,
      };
    }
    const a = anchorRef.current;
    const newW = a.baseW * newScale;
    const newH = a.baseH * newScale;
    rf.updateNode(id, { position: { x: a.rightX - newW, y: a.centerY - newH / 2 } });
    rf.updateNodeData(id, { scale: newScale });
    markDirty();

    if (anchorTimer.current) window.clearTimeout(anchorTimer.current);
    anchorTimer.current = window.setTimeout(() => {
      anchorRef.current = null;
    }, 500);
  }

  function addChild() {
    const parent = rf.getNode(id);
    if (!parent) return;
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
    rf.updateNode(id, { selected: false });
    markDirty();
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
      {/* 위: 가지 추가 · 수정 · 삭제 */}
      <NodeToolbar
        isVisible={!!selected && !d.editing}
        position={Position.Top}
        offset={10}
        className="mind-toolbar"
      >
        <button type="button" className="mind-btn mind-btn--accent" onClick={addChild}>
          ＋ 가지 추가
        </button>
        <button type="button" className="mind-btn" onClick={startEdit}>
          수정
        </button>
        <button type="button" className="mind-btn mind-btn--danger" onClick={remove}>
          삭제
        </button>
      </NodeToolbar>

      {/* 오른쪽(세로 중앙): 크기 조절 +/− — 리사이즈해도 이 버튼은 제자리 */}
      <NodeToolbar
        isVisible={!!selected && !d.editing}
        position={Position.Right}
        align="center"
        offset={8}
        className="mind-size"
      >
        <button
          type="button"
          className="mind-size__btn"
          title="크게"
          aria-label="크게"
          onClick={() => resize(STEP)}
          disabled={scale >= MAX_SCALE - 0.001}
        >
          ＋
        </button>
        <button
          type="button"
          className="mind-size__btn"
          title="작게"
          aria-label="작게"
          onClick={() => resize(-STEP)}
          disabled={scale <= MIN_SCALE + 0.001}
        >
          −
        </button>
      </NodeToolbar>

      {/* 아래: 가지 연결(다른 덩어리와 잇기) */}
      <NodeToolbar
        isVisible={!!selected && !d.editing}
        position={Position.Bottom}
        offset={10}
        className="mind-toolbar"
      >
        <button
          type="button"
          className={`mind-btn ${isConnectSource ? "mind-btn--accent" : ""}`}
          onClick={() => startConnect(id)}
        >
          🔗 가지 연결
        </button>
      </NodeToolbar>

      <Handle type="target" position={Position.Top} className="mind-handle" isConnectable={false} />

      <div
        className={`mind-card ${selected ? "is-selected" : ""} ${d.editing ? "is-editing" : ""} ${
          isConnectSource ? "is-connect-source" : ""
        } ${isConnectTarget ? "is-connect-target" : ""}`}
        style={{ "--ns": scale } as CSSProperties}
        onDoubleClick={startEdit}
      >
        {d.editing ? (
          <textarea
            ref={taRef}
            className="mind-textarea nodrag nowheel"
            // 비제어(defaultValue): 한글 IME 조합 중 리렌더가 값을 되돌려 글자가 깨지는 문제 방지.
            defaultValue={d.text}
            placeholder="내용을 입력하세요…  (Enter 완료 · Shift+Enter 줄바꿈)"
            onChange={(e) => {
              rf.updateNodeData(id, { text: e.target.value });
              markDirty();
            }}
            onCompositionEnd={(e) => {
              // 한글 조합 완료 시 최종 값 반영.
              rf.updateNodeData(id, { text: e.currentTarget.value });
              markDirty();
            }}
            onBlur={finishEdit}
            onKeyDown={(e) => {
              e.stopPropagation();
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
            {d.text ? linkify(d.text) : "클릭 → 수정 으로 내용 입력"}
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
