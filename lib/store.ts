import { promises as fs } from "fs";
import path from "path";
import { neon } from "@neondatabase/serverless";
import type { Board, BoardInput, BoardMeta } from "./types";

/**
 * 저장 계층 — 두 가지 백엔드를 환경변수로 자동 선택한다.
 *  - 운영(공유): Postgres(Neon). 팀원 모두가 같은 DB 를 본다.
 *  - 개발(로컬): DB 연결이 없으면 프로젝트 내 .data/boards.json 파일에 저장.
 * 배포 환경(NODE_ENV=production)에서 DB 가 없으면 API 가 명확히 503 을 반환하도록
 * storageMode 를 노출한다(조용한 데이터 유실 방지).
 */

const DB_URL =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  process.env.POSTGRES_URL_NON_POOLING ||
  "";

const useDb = DB_URL.length > 0;

export const storageMode: "postgres" | "file" = useDb ? "postgres" : "file";

// ---------------------------------------------------------------- Postgres

const sql = useDb ? neon(DB_URL) : null;
let schemaReady: Promise<void> | null = null;

// CREATE TABLE IF NOT EXISTS 는 동시 콜드스타트에서 race-safe 하지 않아
// duplicate-object 계열 오류를 던질 수 있다 → 성공으로 흡수(테이블은 이미 존재).
const DUP_CODES = new Set(["42P07", "23505", "42710"]);

async function ensureSchema(): Promise<void> {
  if (!sql) return;
  if (!schemaReady) {
    schemaReady = (async () => {
      try {
        await sql`CREATE TABLE IF NOT EXISTS boards (
          id         TEXT PRIMARY KEY,
          title      TEXT NOT NULL DEFAULT '',
          author     TEXT NOT NULL DEFAULT '',
          nodes      JSONB NOT NULL DEFAULT '[]'::jsonb,
          edges      JSONB NOT NULL DEFAULT '[]'::jsonb,
          notes      JSONB NOT NULL DEFAULT '[]'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
        // 기존 테이블에 notes 컬럼 없으면 추가(마이그레이션).
        await sql`ALTER TABLE boards ADD COLUMN IF NOT EXISTS notes JSONB NOT NULL DEFAULT '[]'::jsonb`;
      } catch (e) {
        const code = (e as { code?: string })?.code ?? "";
        if (!DUP_CODES.has(code) && !/already exists/i.test(String((e as Error)?.message))) {
          throw e;
        }
      }
    })().catch((e) => {
      // 다음 호출에서 재시도할 수 있도록 실패 시 캐시를 비운다.
      schemaReady = null;
      throw e;
    });
  }
  return schemaReady;
}

type Row = {
  id: string;
  title: string;
  author: string;
  nodes: Board["nodes"] | null;
  edges: Board["edges"] | null;
  notes: Board["notes"] | null;
  created_at: string | Date;
  updated_at: string | Date;
};

function rowToMeta(r: Row): BoardMeta {
  return {
    id: r.id,
    title: r.title,
    author: r.author,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

function rowToBoard(r: Row): Board {
  return { ...rowToMeta(r), nodes: r.nodes ?? [], edges: r.edges ?? [], notes: r.notes ?? [] };
}

// ---------------------------------------------------------------- File (dev)

const FILE = path.join(process.cwd(), ".data", "boards.json");

async function readFile(): Promise<Record<string, Board>> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8")) as Record<string, Board>;
  } catch {
    return {};
  }
}

async function writeFile(data: Record<string, Board>): Promise<void> {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  // 임시파일 → rename 으로 원자적 교체(부분 쓰기/손상 방지).
  const tmp = `${FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmp, FILE);
}

// 파일 모드 read-modify-write 를 프로세스 내에서 직렬화(동시 요청 간 cross-board 유실 방지).
let fileLock: Promise<unknown> = Promise.resolve();
function withFileLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = fileLock.then(fn, fn);
  fileLock = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

// ---------------------------------------------------------------- API

export async function listBoards(): Promise<BoardMeta[]> {
  if (sql) {
    await ensureSchema();
    const rows = (await sql`SELECT id, title, author, created_at, updated_at
      FROM boards ORDER BY updated_at DESC`) as Row[];
    return rows.map(rowToMeta);
  }
  const data = await readFile();
  return Object.values(data)
    .map(
      (b): BoardMeta => ({
        id: b.id,
        title: b.title,
        author: b.author,
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
      }),
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getBoard(id: string): Promise<Board | null> {
  if (sql) {
    await ensureSchema();
    const rows = (await sql`SELECT * FROM boards WHERE id = ${id}`) as Row[];
    return rows.length ? rowToBoard(rows[0]) : null;
  }
  const data = await readFile();
  const b = data[id];
  return b ? { ...b, notes: b.notes ?? [] } : null;
}

export async function saveBoard(input: BoardInput): Promise<Board> {
  const now = new Date().toISOString();
  if (sql) {
    await ensureSchema();
    // created_at 은 ON CONFLICT 시 갱신하지 않아 최초 생성 시각이 보존된다.
    // RETURNING * 로 한 번의 왕복에서 저장 결과를 받아 재조회 경합을 제거.
    const rows = (await sql`INSERT INTO boards (id, title, author, nodes, edges, notes, updated_at)
      VALUES (${input.id}, ${input.title}, ${input.author},
        ${JSON.stringify(input.nodes)}::jsonb, ${JSON.stringify(input.edges)}::jsonb,
        ${JSON.stringify(input.notes)}::jsonb, now())
      ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title,
        author = EXCLUDED.author,
        nodes = EXCLUDED.nodes,
        edges = EXCLUDED.edges,
        notes = EXCLUDED.notes,
        updated_at = now()
      RETURNING *`) as Row[];
    if (!rows.length) throw new Error("저장 결과를 받지 못했습니다.");
    return rowToBoard(rows[0]);
  }
  return withFileLock(async () => {
    const data = await readFile();
    const existing = data[input.id];
    const board: Board = {
      id: input.id,
      title: input.title,
      author: input.author,
      nodes: input.nodes,
      edges: input.edges,
      notes: input.notes,
      createdAt: existing?.createdAt ?? input.createdAt ?? now,
      updatedAt: now,
    };
    data[input.id] = board;
    await writeFile(data);
    return board;
  });
}

export async function deleteBoard(id: string): Promise<void> {
  if (sql) {
    await ensureSchema();
    await sql`DELETE FROM boards WHERE id = ${id}`;
    return;
  }
  return withFileLock(async () => {
    const data = await readFile();
    delete data[id];
    await writeFile(data);
  });
}
