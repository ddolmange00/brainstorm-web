import { NextResponse } from "next/server";
import { listBoards, storageMode } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const boards = await listBoards();
    return NextResponse.json({ boards, storageMode });
  } catch (err) {
    console.error("[boards] list failed:", err);
    return NextResponse.json(
      { error: "브레인스토밍 목록을 불러오지 못했습니다." },
      { status: 500 },
    );
  }
}
