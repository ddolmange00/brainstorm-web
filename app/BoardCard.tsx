"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { BoardMeta } from "@/lib/types";
import { formatKST } from "@/lib/format";

export default function BoardCard({ board, index }: { board: BoardMeta; index?: number }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const label = board.title || "제목 없는 브레인스토밍";
  const tag = index != null ? String(index).padStart(2, "0") : null;

  async function handleDelete(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm(`"${label}" 을(를) 삭제할까요?`)) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/boards/${board.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      router.refresh();
    } catch {
      setDeleting(false);
      alert("삭제에 실패했습니다.");
    }
  }

  return (
    <li className="group relative">
      <Link
        href={`/board/${board.id}`}
        className="flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--border-2)] bg-[var(--surface)] shadow-[var(--shadow)] transition hover:-translate-y-0.5 hover:border-[var(--accent)] hover:shadow-[var(--shadow-lg)]"
      >
        {/* 운송장 헤더 라인 */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2">
          <span className="meta text-[var(--text-muted)]">보드 {tag ?? "—"}</span>
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
        </div>

        <div className="flex flex-1 flex-col p-4">
          <h3 className="line-clamp-2 pr-6 text-[15px] font-semibold leading-snug text-[var(--text)]">
            {label}
          </h3>
          <div className="mt-auto flex items-center gap-2 pt-5">
            <span className="mono inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2 py-1 text-[11px] font-semibold text-[var(--accent-strong)]">
              {board.author || "익명"}
            </span>
            <span className="meta">{formatKST(board.updatedAt)}</span>
          </div>
        </div>
      </Link>

      <button
        type="button"
        onClick={handleDelete}
        disabled={deleting}
        aria-label="보드 삭제"
        title="삭제"
        className="absolute right-2.5 top-1.5 rounded-lg px-1.5 py-1 text-[13px] text-[var(--text-muted)] opacity-0 transition hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] group-hover:opacity-100 disabled:opacity-40"
      >
        🗑
      </button>
    </li>
  );
}
