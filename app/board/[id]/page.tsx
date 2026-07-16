import { getBoard } from "@/lib/store";
import Editor from "./Editor";

export const dynamic = "force-dynamic";

export default async function BoardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const board = await getBoard(id);
  return <Editor id={id} initial={board} />;
}
