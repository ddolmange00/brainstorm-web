import { NextRequest, NextResponse } from "next/server";
import { deleteBoard, getBoard, saveBoard, storageMode } from "@/lib/store";
import { normalizeEdges, normalizeNodes, normalizeNotes, LIMITS } from "@/lib/normalize";
import { isValidBoardId } from "@/lib/id";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 8_000_000; // 8MB — 파싱 전 방어(App Router엔 bodyParser 상한이 없음)

function badId() {
  return NextResponse.json({ error: "잘못된 보드 주소입니다." }, { status: 400 });
}

// 배포 환경인데 공유 DB 가 설정되지 않았으면 쓰기를 막는다(로컬 파일은 배포 시 휘발 → 유실 방지).
function dbMisconfigured(): NextResponse | null {
  if (process.env.NODE_ENV === "production" && storageMode === "file") {
    return NextResponse.json(
      {
        error:
          "공유 데이터베이스가 연결되지 않았습니다. Vercel 프로젝트에 Postgres 를 연결한 뒤 다시 시도하세요.",
      },
      { status: 503 },
    );
  }
  return null;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isValidBoardId(id)) return badId();
  try {
    const board = await getBoard(id);
    if (!board) {
      return NextResponse.json({ error: "보드를 찾을 수 없습니다." }, { status: 404 });
    }
    return NextResponse.json({ board });
  } catch (err) {
    console.error("[boards] get failed:", err);
    return NextResponse.json({ error: "보드를 불러오지 못했습니다." }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isValidBoardId(id)) return badId();
  const blocked = dbMisconfigured();
  if (blocked) return blocked;

  const declaredLen = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLen) && declaredLen > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "저장 데이터가 너무 큽니다." }, { status: 413 });
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;

    // 초과분을 조용히 절단(유실)하지 않고 명시적으로 거부.
    const rawNodes = Array.isArray(body.nodes) ? body.nodes.length : 0;
    const rawEdges = Array.isArray(body.edges) ? body.edges.length : 0;
    const rawNotes = Array.isArray(body.notes) ? body.notes.length : 0;
    if (rawNodes > LIMITS.nodes || rawEdges > LIMITS.edges || rawNotes > LIMITS.notes) {
      return NextResponse.json(
        {
          error: `덩어리는 최대 ${LIMITS.nodes}개, 연결은 최대 ${LIMITS.edges}개, 메모는 최대 ${LIMITS.notes}개까지 저장할 수 있습니다.`,
        },
        { status: 413 },
      );
    }

    const title = (typeof body.title === "string" ? body.title : "").trim().slice(0, 200);
    const author = (typeof body.author === "string" ? body.author : "").trim().slice(0, 100);
    const nodes = normalizeNodes(body.nodes);
    const edges = normalizeEdges(body.edges, nodes);
    const notes = normalizeNotes(body.notes);

    const board = await saveBoard({ id, title, author, nodes, edges, notes });
    return NextResponse.json({ board });
  } catch (err) {
    console.error("[boards] save failed:", err);
    return NextResponse.json({ error: "저장에 실패했습니다." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isValidBoardId(id)) return badId();
  const blocked = dbMisconfigured();
  if (blocked) return blocked;

  try {
    await deleteBoard(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[boards] delete failed:", err);
    return NextResponse.json({ error: "삭제에 실패했습니다." }, { status: 500 });
  }
}
