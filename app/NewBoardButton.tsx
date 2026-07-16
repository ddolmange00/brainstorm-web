"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { newId } from "@/lib/id";

export default function NewBoardButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        router.push(`/board/${newId()}`);
      }}
      className="btn btn-primary btn-lg"
    >
      <span className="text-lg leading-none">＋</span>
      새 페이지 생성
    </button>
  );
}
