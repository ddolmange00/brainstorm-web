"use client";

import "@xyflow/react/dist/style.css";

import type * as React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  useReactFlow,
  type Node,
  type Edge,
  type NodeTypes,
  type EdgeTypes,
  type OnNodesChange,
  type OnEdgesChange,
} from "@xyflow/react";
import MindNode from "./MindNode";
import NoteNode from "./NoteNode";
import FloatingEdge from "./FloatingEdge";
import RouteGlyph from "../../RouteGlyph";
import { newId } from "@/lib/id";
import { ConnectContext } from "./connect-context";
import type { Board, MindNodeData, NoteData, SerializedNode, SerializedNote } from "@/lib/types";

const nodeTypes: NodeTypes = { mind: MindNode, note: NoteNode };
const edgeTypes: EdgeTypes = { floating: FloatingEdge };
// floating: 노드 마주보는 면을 잇는 곡선(드래그 시 덜 꼬임). 인라인 style 로 앰버 stroke 강제.
const defaultEdgeOptions = {
  type: "floating" as const,
  style: { stroke: "var(--accent)", strokeWidth: 2 },
};

function toFlowNodes(board: Board | null): Node[] {
  const mind = (board?.nodes ?? []).map((n) => ({
    id: n.id,
    type: "mind",
    position: n.position,
    data: (n.data.scale != null
      ? { text: n.data.text, scale: n.data.scale }
      : { text: n.data.text }) as MindNodeData,
  }));
  // 포스트잇은 덩어리보다 아래 레이어에 깔리도록 앞에 배치.
  const notes = (board?.notes ?? []).map((n) => ({
    id: n.id,
    type: "note",
    position: n.position,
    data: { ...n.data } as NoteData,
  }));
  return [...notes, ...mind];
}

function toFlowEdges(board: Board | null): Edge[] {
  return (board?.edges ?? []).map((e) => ({ id: e.id, source: e.source, target: e.target }));
}

function deriveTitle(nodes: SerializedNode[]): string {
  const first = nodes.find((n) => n.data.text.trim().length > 0);
  if (!first) return "제목 없는 브레인스토밍";
  return first.data.text.trim().split("\n")[0].slice(0, 40);
}

export default function Editor({ id, initial }: { id: string; initial: Board | null }) {
  return (
    <ReactFlowProvider>
      <EditorInner id={id} initial={initial} />
    </ReactFlowProvider>
  );
}

function EditorInner({ id, initial }: { id: string; initial: Board | null }) {
  const rf = useReactFlow();
  const wrapRef = useRef<HTMLDivElement>(null);

  const [nodes, , onNodesChange] = useNodesState(toFlowNodes(initial));
  const [edges, , onEdgesChange] = useEdgesState(toFlowEdges(initial));
  const [title, setTitle] = useState(initial?.title ?? "");
  const [author, setAuthor] = useState(initial?.author ?? "");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  // 테마: SSR 은 라이트로 렌더되므로 첫 클라이언트 렌더도 라이트로 맞춘 뒤(하이드레이션 일치)
  // 마운트 후 실제 prefers-color-scheme 을 반영한다.
  const [colorMode, setColorMode] = useState<"light" | "dark">("light");
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => setColorMode(mq.matches ? "dark" : "light");
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // 미저장 변경 추적(이탈 경고용). ref 로 최신값을 리스너에서 읽는다.
  const dirtyRef = useRef(false);
  const markDirty = useCallback(() => {
    dirtyRef.current = true;
  }, []);

  // "가지 연결" 모드: 출발 덩어리를 고르고 다른 덩어리를 클릭하면 이어짐(분리된 덩어리도 연결).
  const [connectingFrom, setConnectingFrom] = useState<string | null>(null);
  const connectingRef = useRef<string | null>(null);
  const startConnect = useCallback((nodeId: string) => {
    connectingRef.current = nodeId;
    setConnectingFrom(nodeId);
  }, []);
  const cancelConnect = useCallback(() => {
    connectingRef.current = null;
    setConnectingFrom(null);
  }, []);

  const onNodeClick = useCallback(
    (_e: React.MouseEvent, node: Node) => {
      const from = connectingRef.current;
      if (!from || node.type !== "mind" || node.id === from) return;
      const exists = rf
        .getEdges()
        .some(
          (e) =>
            (e.source === from && e.target === node.id) ||
            (e.source === node.id && e.target === from),
        );
      if (!exists) rf.addEdges({ id: `e-${from}-${node.id}`, source: from, target: node.id });
      cancelConnect();
      markDirty();
    },
    [rf, cancelConnect, markDirty],
  );

  // 우상단 팔레트에서 끌어온 포스트잇을 놓은 지점에 생성.
  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      if (!e.dataTransfer.types.includes("application/x-note")) return;
      const pos = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      rf.addNodes({
        id: newId(),
        type: "note",
        position: { x: pos.x - 95, y: pos.y - 95 },
        data: { html: "", color: "yellow", opacity: 1, w: 190, h: 190 } as NoteData,
        selected: true,
      });
      markDirty();
    },
    [rf, markDirty],
  );
  const onDragOver = useCallback((e: React.DragEvent) => {
    if (e.dataTransfer.types.includes("application/x-note")) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
    }
  }, []);

  const handleNodesChange = useCallback<OnNodesChange>(
    (changes) => {
      onNodesChange(changes);
      if (changes.some((c) => c.type !== "select" && c.type !== "dimensions")) markDirty();
    },
    [onNodesChange, markDirty],
  );
  const handleEdgesChange = useCallback<OnEdgesChange>(
    (changes) => {
      onEdgesChange(changes);
      if (changes.some((c) => c.type !== "select")) markDirty();
    },
    [onEdgesChange, markDirty],
  );

  const addRoot = useCallback(() => {
    const rect = wrapRef.current?.getBoundingClientRect();
    const center = rect
      ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
      : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const pos = rf.screenToFlowPosition(center);
    rf.addNodes({
      id: newId(),
      type: "mind",
      position: { x: pos.x - 90, y: pos.y - 30 },
      data: { text: "", editing: true } satisfies MindNodeData,
      selected: true,
    });
    markDirty();
  }, [rf, markDirty]);

  const openSave = useCallback(() => {
    if (typeof window !== "undefined") {
      const remembered = localStorage.getItem("bs_author") ?? "";
      setAuthor((prev) => prev || remembered);
    }
    setErrorMsg("");
    setDialogOpen(true);
  }, []);

  const doSave = useCallback(async () => {
    const name = author.trim();
    if (!name) {
      setErrorMsg("작성자 이름을 입력해 주세요.");
      return;
    }
    setStatus("saving");
    setErrorMsg("");

    const all = rf.getNodes();
    const payloadNodes: SerializedNode[] = all
      .filter((n) => n.type === "mind")
      .map((n) => {
        const nd = n.data as MindNodeData;
        return {
          id: n.id,
          type: "mind",
          position: n.position,
          data:
            typeof nd?.scale === "number"
              ? { text: nd.text ?? "", scale: nd.scale }
              : { text: nd?.text ?? "" },
        };
      });
    const payloadNotes: SerializedNote[] = all
      .filter((n) => n.type === "note")
      .map((n) => {
        const nd = n.data as NoteData;
        return {
          id: n.id,
          type: "note",
          position: n.position,
          data: {
            html: nd?.html ?? "",
            color: nd?.color ?? "yellow",
            opacity: typeof nd?.opacity === "number" ? nd.opacity : 1,
            w: typeof nd?.w === "number" ? nd.w : 190,
            h: typeof nd?.h === "number" ? nd.h : 190,
          },
        };
      });
    const payloadEdges = rf.getEdges().map((e) => ({ id: e.id, source: e.source, target: e.target }));
    const finalTitle = title.trim() || deriveTitle(payloadNodes);

    try {
      const res = await fetch(`/api/boards/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: finalTitle,
          author: name,
          nodes: payloadNodes,
          edges: payloadEdges,
          notes: payloadNotes,
        }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error ?? "저장에 실패했습니다.");
      }
      if (typeof window !== "undefined") localStorage.setItem("bs_author", name);
      dirtyRef.current = false;
      setTitle(finalTitle);
      setStatus("saved");
      setDialogOpen(false);
      window.setTimeout(() => setStatus("idle"), 2500);
    } catch (e) {
      setStatus("error");
      setErrorMsg(e instanceof Error ? e.message : "저장에 실패했습니다.");
    }
  }, [author, id, rf, title]);

  // Cmd/Ctrl+S → 저장. capture 단계로 등록해 노드 편집 중 textarea 의 stopPropagation 을 우회.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        openSave();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [openSave]);

  // 미저장 변경이 있을 때 새로고침/탭닫기/뒤로가기 경고.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  return (
    <ConnectContext.Provider value={{ connectingFrom, startConnect, markDirty }}>
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden">
      {/* 상단바 */}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2.5">
        <Link
          href="/"
          onClick={(e) => {
            if (
              dirtyRef.current &&
              !window.confirm("저장하지 않은 변경이 있습니다. 목록으로 나갈까요?")
            ) {
              e.preventDefault();
            }
          }}
          className="btn btn-ghost"
        >
          ← 목록
        </Link>

        <div className="hidden items-center gap-2 md:flex">
          <RouteGlyph width={40} />
          <span className="eyebrow whitespace-nowrap">물류데이터 AI 공모전 팀</span>
        </div>
        <span className="hidden h-5 w-px bg-[var(--border)] md:block" />

        <div className="flex min-w-0 flex-1 items-center">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="브레인스토밍 제목"
            className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-1.5 text-[15px] font-semibold text-[var(--text)] outline-none placeholder:font-normal placeholder:text-[var(--text-muted)] focus:bg-[var(--surface-2)]"
          />
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={addRoot} className="btn btn-secondary">
            ＋ 덩어리 추가
          </button>
          <button type="button" onClick={openSave} className="btn btn-primary">
            저장
          </button>
        </div>
      </header>

      {/* 캔버스 */}
      <div ref={wrapRef} className="relative flex-1" onDrop={onDrop} onDragOver={onDragOver}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={handleNodesChange}
          onEdgesChange={handleEdgesChange}
          onNodeClick={onNodeClick}
          onPaneClick={cancelConnect}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          defaultEdgeOptions={defaultEdgeOptions}
          nodesConnectable={false}
          deleteKeyCode={null}
          zoomOnDoubleClick={false}
          colorMode={colorMode}
          minZoom={0.2}
          maxZoom={2}
          fitView
          fitViewOptions={{ padding: 0.3, maxZoom: 1 }}
          proOptions={{ hideAttribution: false }}
        >
          <Background variant={BackgroundVariant.Dots} gap={26} size={1.2} />
          <Controls showInteractive={false} />
          <MiniMap pannable zoomable nodeColor={(n) => (n.type === "note" ? "#e8b04a" : "var(--accent)")} />
        </ReactFlow>

        {/* 포스트잇 팔레트(끌어서 화이트보드에 붙이기) */}
        <div className="pointer-events-none absolute right-4 top-4 z-10 flex flex-col items-center gap-1.5">
          <div
            className="note-palette pointer-events-auto"
            draggable
            title="끌어서 화이트보드에 붙이기"
            onDragStart={(e) => {
              e.dataTransfer.setData("application/x-note", "1");
              e.dataTransfer.effectAllowed = "move";
            }}
          >
            <span className="note-palette__corner" aria-hidden="true" />
            메모
          </div>
          <span className="meta text-[11px] text-[var(--text-muted)]">끌어서 붙이기</span>
        </div>

        {/* 가지 연결 안내 배너 */}
        {connectingFrom && (
          <div className="pointer-events-none absolute left-1/2 top-4 z-10 -translate-x-1/2 rounded-full border border-[var(--accent)] bg-[var(--surface)] px-4 py-2 text-sm font-medium text-[var(--text)] shadow-[var(--shadow-lg)]">
            🔗 이을 다른 덩어리를 클릭하세요{" "}
            <span className="text-[var(--text-muted)]">(빈 곳 클릭 시 취소)</span>
          </div>
        )}

        {nodes.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-5 px-6 text-center">
            <RouteGlyph width={96} className="opacity-80" />
            <div className="space-y-1.5">
              <p className="eyebrow">빈 캔버스</p>
              <p className="text-[15px] text-[var(--text-muted)]">
                첫 <b className="text-[var(--text)]">덩어리</b>를 추가해 아이디어를 시작하세요.
              </p>
            </div>
            <button type="button" onClick={addRoot} className="btn btn-primary btn-lg pointer-events-auto">
              ＋ 덩어리 추가
            </button>
          </div>
        )}
      </div>

      {/* 저장 다이얼로그 */}
      {dialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setDialogOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-lg)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2">
              <RouteGlyph width={38} />
              <span className="eyebrow">저장</span>
            </div>
            <h3 className="mt-3 text-lg font-bold text-[var(--text)]">브레인스토밍 저장</h3>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              저장하면 팀 목록에 올라가고, 누가 만들었는지 함께 표시됩니다.
            </p>

            <label className="mt-5 block text-sm font-medium text-[var(--text)]">제목</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 라스트마일 배송 최적화"
              className="mt-1.5 w-full rounded-lg border border-[var(--border-2)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />

            <label className="mt-4 block text-sm font-medium text-[var(--text)]">
              작성자 이름 <span className="text-[var(--danger)]">*</span>
            </label>
            <input
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="이름을 입력하세요"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") doSave();
              }}
              className="mt-1.5 w-full rounded-lg border border-[var(--border-2)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />

            {errorMsg && <p className="mt-2.5 text-sm text-[var(--danger)]">{errorMsg}</p>}

            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setDialogOpen(false)} className="btn btn-secondary">
                취소
              </button>
              <button
                type="button"
                onClick={doSave}
                disabled={status === "saving" || !author.trim()}
                className="btn btn-primary"
              >
                {status === "saving" ? "저장 중…" : "저장"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 저장 완료 토스트 */}
      {status === "saved" && (
        <div className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold text-[var(--text)] shadow-[var(--shadow-lg)]">
          <span className="h-2 w-2 rounded-full bg-[var(--accent)]" aria-hidden="true" />
          저장되었습니다
        </div>
      )}
    </div>
    </ConnectContext.Provider>
  );
}
