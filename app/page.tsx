import { listBoards, storageMode } from "@/lib/store";
import NewBoardButton from "./NewBoardButton";
import BoardCard from "./BoardCard";
import RouteGlyph from "./RouteGlyph";

export const dynamic = "force-dynamic";

export default async function Home() {
  const boards = await listBoards();
  const count = String(boards.length).padStart(2, "0");

  return (
    <main className="mx-auto w-full max-w-5xl px-6 pb-28">
      <header className="pt-14 pb-10">
        <div className="flex items-center gap-2.5">
          <RouteGlyph />
          <span className="eyebrow">물류데이터 AI 공모전 팀</span>
        </div>

        <h1 className="mt-6 text-[2.6rem] font-extrabold leading-[1.08] tracking-tight sm:text-5xl">
          생각을 잇는
          <br />
          브레인스토밍 네트워크
        </h1>
        <p className="mt-4 max-w-2xl break-keep text-[15px] leading-relaxed text-[var(--text-muted)]">
          덩어리(생각)를 놓고 가지로 이어 아이디어를 라우팅하세요. 저장하면 팀원 모두가 같은 보드를
          봅니다.
        </p>

        <div className="mt-7">
          <NewBoardButton />
        </div>

        {storageMode === "file" && (
          <p className="mt-6 flex items-start gap-2 rounded-xl border border-[var(--border-2)] bg-[var(--surface)] px-4 py-3 text-[13px] leading-relaxed text-[var(--text-muted)]">
            <span className="mono mt-px shrink-0 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--accent-strong)]">
              LOCAL
            </span>
            <span>
              지금은 <b className="text-[var(--text)]">이 컴퓨터에만</b> 저장됩니다. 팀 공유를 켜려면
              배포 시 Postgres를 연결하세요 — <code className="mono">README.md</code>
            </span>
          </p>
        )}
      </header>

      <section>
        <div className="mb-5 flex items-baseline gap-3 border-t border-[var(--border)] pt-5">
          <h2 className="text-sm font-semibold text-[var(--text)]">저장된 브레인스토밍</h2>
          <span className="meta">{count}</span>
        </div>

        {boards.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-2)] bg-[var(--surface)] px-6 py-20 text-center">
            <div className="mx-auto mb-4 w-fit opacity-70">
              <RouteGlyph width={64} />
            </div>
            <p className="text-[15px] font-semibold text-[var(--text)]">
              아직 만들어진 보드가 없습니다
            </p>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">
              <b className="text-[var(--text)]">새 페이지 생성</b>으로 첫 아이디어를 펼쳐보세요.
            </p>
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {boards.map((b, i) => (
              <BoardCard key={b.id} board={b} index={i + 1} />
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
