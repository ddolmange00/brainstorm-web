"use client";

import type * as React from "react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { NodeToolbar, Position, useReactFlow, useStore, type NodeProps } from "@xyflow/react";
import type { NoteColor, NoteData } from "@/lib/types";
import { sanitizeNoteHtml } from "@/lib/sanitize";
import { useConnect } from "./connect-context";

const MIN_SIZE = 120;
const MAX_SIZE = 800;

const NOTE_BG: Record<NoteColor, string> = {
  yellow: "#fff3b0",
  pink: "#ffd7e3",
  blue: "#cfe6ff",
  green: "#d4f3d8",
  gray: "#e8eaf0",
};
const BG_COLORS: NoteColor[] = ["yellow", "pink", "blue", "green", "gray"];
const TEXT_COLORS = ["#1a1a1a", "#d0453e", "#1d6fb8", "#2f9e44", "#e8850c", "#8b5cf6"];

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

export default function NoteNode({ id, data, selected }: NodeProps) {
  const d = data as NoteData;
  const rf = useReactFlow();
  const bodyRef = useRef<HTMLDivElement>(null);
  const editingRef = useRef(false);
  const savedRangeRef = useRef<Range | null>(null); // 버튼 클릭 시 선택이 날아가도 복원용
  const [fmtOpen, setFmtOpen] = useState(false);
  const { markDirty } = useConnect();
  const zoom = useStore((s) => s.transform[2]); // 화면 픽셀 → 플로우 좌표 변환용
  const resizeRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  // 리사이즈 중 언마운트되면 window 리스너 정리.
  useEffect(() => () => cleanupRef.current?.(), []);

  // 살균된 html 을 주입(편집 중엔 커서 유지 위해 재주입 안 함).
  useEffect(() => {
    if (bodyRef.current && !editingRef.current) {
      bodyRef.current.innerHTML = sanitizeNoteHtml(d.html || "");
    }
  }, [d.html]);

  function commit() {
    if (!bodyRef.current) return;
    rf.updateNodeData(id, { html: sanitizeNoteHtml(bodyRef.current.innerHTML) });
    markDirty();
  }

  function saveSelection() {
    const sel = window.getSelection();
    if (
      sel &&
      sel.rangeCount > 0 &&
      !sel.isCollapsed &&
      bodyRef.current?.contains(sel.getRangeAt(0).commonAncestorContainer)
    ) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
      return true;
    }
    return false;
  }

  function refreshFmt() {
    setFmtOpen(saveSelection());
  }

  // 현재 선택(없으면 저장해둔 선택 복원)을 반환.
  function workingRange(): Range | null {
    const sel = window.getSelection();
    if (
      sel &&
      sel.rangeCount > 0 &&
      !sel.isCollapsed &&
      bodyRef.current?.contains(sel.getRangeAt(0).commonAncestorContainer)
    ) {
      return sel.getRangeAt(0);
    }
    const saved = savedRangeRef.current;
    if (saved && bodyRef.current?.contains(saved.commonAncestorContainer)) {
      const s = window.getSelection();
      s?.removeAllRanges();
      s?.addRange(saved);
      return saved;
    }
    return null;
  }

  // 선택된 텍스트를 인라인 스타일 span 으로 감싼다(중첩 시 안쪽이 우선 → 토글/덮어쓰기 가능).
  function applyStyle(style: Partial<CSSStyleDeclaration>) {
    bodyRef.current?.focus();
    const range = workingRange();
    if (!range) return;
    const span = document.createElement("span");
    Object.assign(span.style, style);
    try {
      range.surroundContents(span);
    } catch {
      const frag = range.extractContents();
      span.appendChild(frag);
      range.insertNode(span);
    }
    // 방금 서식 준 곳을 다시 선택 → 연속 서식(굵게+색 등) 가능.
    const sel = window.getSelection();
    sel?.removeAllRanges();
    const r = document.createRange();
    r.selectNodeContents(span);
    sel?.addRange(r);
    savedRangeRef.current = r.cloneRange();
    commit();
  }

  function toggleBold() {
    const range = workingRange();
    if (!range) return;
    const startEl =
      range.startContainer.nodeType === 3
        ? range.startContainer.parentElement
        : (range.startContainer as HTMLElement);
    const weight = startEl ? getComputedStyle(startEl).fontWeight : "400";
    const isBold = weight === "bold" || parseInt(weight, 10) >= 600;
    applyStyle({ fontWeight: isBold ? "400" : "700" }); // 이미 굵으면 얇게(토글)
  }

  function bumpSize(step: number) {
    const range = workingRange();
    if (!range) return;
    const startEl =
      range.startContainer.nodeType === 3
        ? range.startContainer.parentElement
        : (range.startContainer as HTMLElement);
    const cur = startEl ? parseFloat(getComputedStyle(startEl).fontSize) || 15 : 15;
    applyStyle({ fontSize: `${clamp(cur + step, 9, 48)}px` });
  }

  const setOpacity = (delta: number) => {
    rf.updateNodeData(id, { opacity: clamp((d.opacity ?? 1) + delta, 0.4, 1) });
    markDirty();
  };
  const setColor = (c: NoteColor) => {
    rf.updateNodeData(id, { color: c });
    markDirty();
  };
  const remove = () => rf.deleteElements({ nodes: [{ id }] });

  // 우측 하단 핸들 드래그로 메모 크기 조절(글자 크기는 고정). 화면 이동량 ÷ zoom = 플로우 좌표 이동량.
  // pointer/mouse 둘 다 + window 리스너로 추적(캡처 불필요, 자동화·실사용 모두 호환).
  const beginResize = (e: React.PointerEvent | React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (resizeRef.current) return; // pointerdown+mousedown 중복 시작 방지
    const z = zoom || 1;
    const start = { x: e.clientX, y: e.clientY, w: d.w ?? 190, h: d.h ?? 190 };
    resizeRef.current = start;
    const move = (ev: PointerEvent | MouseEvent) => {
      const w = clamp(start.w + (ev.clientX - start.x) / z, MIN_SIZE, MAX_SIZE);
      const h = clamp(start.h + (ev.clientY - start.y) / z, MIN_SIZE, MAX_SIZE);
      rf.updateNodeData(id, { w, h });
    };
    const end = () => {
      resizeRef.current = null;
      cleanupRef.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", end);
      markDirty();
    };
    cleanupRef.current = end;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);
  };

  // 툴바 버튼: pointerdown 을 막아 React Flow 가 노트를 선택 해제/블러하지 못하게 한다(버튼이 사라지는 문제 해결).
  const arm = (e: React.PointerEvent | React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <>
      {/* 노트 조작: 투명도 · 배경색 · 삭제 */}
      <NodeToolbar isVisible={!!selected} position={Position.Top} offset={8} className="note-toolbar">
        <button type="button" className="mind-btn mind-btn--icon" title="더 투명하게" onPointerDown={arm} onMouseDown={arm} onClick={() => setOpacity(-0.15)}>
          ◐−
        </button>
        <button type="button" className="mind-btn mind-btn--icon" title="더 진하게" onPointerDown={arm} onMouseDown={arm} onClick={() => setOpacity(0.15)}>
          ◑＋
        </button>
        <span className="mind-div" aria-hidden="true" />
        {BG_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            className={`note-swatch ${d.color === c ? "is-on" : ""}`}
            style={{ background: NOTE_BG[c] }}
            title="메모 색"
            aria-label={`메모 색 ${c}`}
            onPointerDown={arm}
            onMouseDown={arm}
            onClick={() => setColor(c)}
          />
        ))}
        <span className="mind-div" aria-hidden="true" />
        <button type="button" className="mind-btn mind-btn--danger" onPointerDown={arm} onMouseDown={arm} onClick={remove}>
          삭제
        </button>
      </NodeToolbar>

      {/* 글자 서식: 굵게(토글) · 크기 · 색 (텍스트 선택 시) */}
      <NodeToolbar isVisible={!!selected && fmtOpen} position={Position.Bottom} offset={8} className="note-fmt">
        <button type="button" className="mind-btn" title="굵게(다시 누르면 얇게)" onPointerDown={arm} onMouseDown={arm} onClick={toggleBold}>
          <b>B</b>
        </button>
        <button type="button" className="mind-btn mind-btn--icon" title="글자 작게" onPointerDown={arm} onMouseDown={arm} onClick={() => bumpSize(-2)}>
          A−
        </button>
        <button type="button" className="mind-btn mind-btn--icon" title="글자 크게" onPointerDown={arm} onMouseDown={arm} onClick={() => bumpSize(2)}>
          A＋
        </button>
        <span className="mind-div" aria-hidden="true" />
        {TEXT_COLORS.map((col) => (
          <button
            key={col}
            type="button"
            className="fmt-color"
            style={{ background: col }}
            title="글자 색"
            aria-label={`글자 색 ${col}`}
            onPointerDown={arm}
            onMouseDown={arm}
            onClick={() => applyStyle({ color: col })}
          />
        ))}
      </NodeToolbar>

      <div
        className={`note ${selected ? "is-selected" : ""}`}
        style={
          {
            "--note-bg": NOTE_BG[d.color] ?? NOTE_BG.yellow,
            opacity: d.opacity ?? 1,
            width: d.w ?? 190,
            height: d.h ?? 190,
          } as CSSProperties
        }
      >
        <div className="note-grip" title="여기를 잡아 이동" />
        <div
          ref={bodyRef}
          className="note-body nodrag nowheel"
          contentEditable
          suppressContentEditableWarning
          data-placeholder="메모를 입력하세요…"
          onFocus={() => {
            editingRef.current = true;
          }}
          onBlur={(e) => {
            const rt = e.relatedTarget as HTMLElement | null;
            if (rt && rt.closest(".note-fmt, .note-toolbar")) return; // 툴바로 이동 → 유지
            editingRef.current = false;
            setFmtOpen(false);
            commit();
          }}
          onMouseUp={refreshFmt}
          onKeyUp={refreshFmt}
          onKeyDown={(e) => e.stopPropagation()}
        />
        <div
          className="note-resize nodrag nopan"
          title="드래그해서 크기 조절"
          onPointerDown={beginResize}
          onMouseDown={beginResize}
        />
      </div>
    </>
  );
}
