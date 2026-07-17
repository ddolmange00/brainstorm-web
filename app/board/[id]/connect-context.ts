import { createContext, useContext } from "react";

// Editor → 노드/노트 로 공유하는 편집 컨텍스트("가지 연결" 상태 + 미저장 표시).
type EditorCtx = {
  connectingFrom: string | null;
  startConnect: (id: string) => void;
  markDirty: () => void;
};

export const ConnectContext = createContext<EditorCtx>({
  connectingFrom: null,
  startConnect: () => {},
  markDirty: () => {},
});

export const useConnect = () => useContext(ConnectContext);
