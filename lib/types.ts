// 공유 데이터 계약 (SSOT) — 클라이언트/서버/DB 가 모두 이 모양을 따른다.

export type MindNodeData = {
  text: string;
  editing?: boolean; // 편집 중 여부 (저장 시 제거되는 UI 전용 플래그)
  scale?: number; // 사용자가 조절한 덩어리 크기 배율(미설정이면 역할 기반 자동)
};

export type SerializedNode = {
  id: string;
  type: "mind";
  position: { x: number; y: number };
  data: { text: string; scale?: number };
};

export type SerializedEdge = {
  id: string;
  source: string;
  target: string;
};

// ---- 포스트잇 메모 ----
export type NoteColor = "yellow" | "pink" | "blue" | "green" | "gray";

export type NoteData = {
  html: string; // 살균된 리치텍스트
  color: NoteColor;
  opacity: number; // 0.4 ~ 1
  w: number;
  h: number;
};

export type SerializedNote = {
  id: string;
  type: "note";
  position: { x: number; y: number };
  data: NoteData;
};

export type BoardMeta = {
  id: string;
  title: string;
  author: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
};

export type Board = BoardMeta & {
  nodes: SerializedNode[];
  edges: SerializedEdge[];
  notes: SerializedNote[];
};

export type BoardInput = {
  id: string;
  title: string;
  author: string;
  nodes: SerializedNode[];
  edges: SerializedEdge[];
  notes: SerializedNote[];
  createdAt?: string;
};
