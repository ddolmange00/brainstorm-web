# 물류데이터 AI 공모전 팀 · 브레인스토밍 보드

팀원들이 링크 하나로 접속해 **마인드맵**으로 아이디어를 펼치고, 저장하면 **누가 만든 무엇인지**를 서로 확인하는 공유 협업 툴입니다.

- **홈**: 저장된 브레인스토밍 목록(작성자·시각 포함) + `새 페이지 생성`
- **에디터**: `덩어리 추가` → 덩어리 클릭 → `수정 / 가지 추가 / 삭제` → 가지가 무한히 이어짐
- **저장**: 작성자 이름을 적어 저장하면 팀 목록에 올라감

스택: Next.js 16 (App Router) · React Flow(@xyflow/react) · Postgres(Neon) · Tailwind CSS v4.

---

## 1. 로컬에서 실행 (내 컴퓨터에서 확인)

```bash
npm install
npm run dev
# http://localhost:3000 접속
```

데이터베이스 설정이 없으면 자동으로 **로컬 파일 저장 모드**로 동작합니다(`.data/boards.json`).
내 컴퓨터에서 혼자 써볼 때 편합니다. **팀 공유는 안 됩니다** — 공유하려면 아래 배포가 필요합니다.

---

## 2. 팀 공유용 배포 (Vercel + Postgres) — 권장

한 번만 설정하면 팀원 모두가 같은 URL로 접속해 같은 데이터를 봅니다.

### 2-1. Vercel에 배포

1. 이 폴더를 GitHub 저장소에 올립니다(또는 Vercel CLI 사용).
2. [vercel.com](https://vercel.com) 로그인 → **Add New… → Project** → 저장소 선택 → **Deploy**.
   - 프레임워크는 Next.js로 자동 감지됩니다. 별도 설정 불필요.

### 2-2. 공유 데이터베이스 연결 (Neon Postgres)

1. 배포된 프로젝트 → 상단 **Storage** 탭 → **Create Database** → **Neon (Postgres)** 선택 → 생성.
2. 생성된 DB를 이 프로젝트에 **Connect**. 이때 연결 문자열이 환경변수(`DATABASE_URL` 또는 `POSTGRES_URL`)로 **자동 주입**됩니다.
3. **Deployments** 탭에서 최신 배포를 **Redeploy**(환경변수 반영).

> 표(`boards`)는 앱이 첫 요청 때 **자동 생성**합니다(`CREATE TABLE IF NOT EXISTS`). 수동 마이그레이션 불필요.

### 2-3. 확인

- 배포 URL에 접속 → `새 페이지 생성` → 덩어리 만들고 → `저장`(이름 입력).
- 다른 기기/브라우저로 같은 URL 접속 → 방금 저장한 항목이 목록에 보이면 공유 성공.

배포 환경에서 DB가 연결되지 않았으면, 저장 시 앱이 `공유 데이터베이스가 연결되지 않았습니다` 라고 명확히 알려줍니다(데이터 유실 방지).

---

## 3. 환경변수

| 변수 | 용도 |
|---|---|
| `DATABASE_URL` 또는 `POSTGRES_URL` | Postgres(Neon) 연결 문자열. Vercel에서 DB 연결 시 자동 주입. |

로컬에서 공유 DB로 테스트하려면 `.env.example`을 `.env.local`로 복사하고 연결 문자열을 채우세요.

---

## 4. 알아둘 점

- **동시 편집**: 저장은 보드 단위 덮어쓰기(마지막 저장이 이김)입니다. 실시간 공동편집은 아니며, 팀원이 각자 페이지를 만들고 저장해 공유하는 방식입니다.
- **접근 제한 없음**: 링크를 아는 사람은 누구나 보고/편집/삭제할 수 있는 신뢰된 팀 내부용입니다. 외부 공개가 필요하면 인증을 추가하세요.

## 5. 파일 구조

```
app/
  page.tsx                 홈(목록)
  NewBoardButton.tsx       새 페이지 생성 버튼
  BoardCard.tsx            목록 카드(+삭제)
  board/[id]/
    page.tsx               보드 로드(서버)
    Editor.tsx             캔버스·상단바·저장 다이얼로그
    MindNode.tsx           덩어리 노드 + 수정/가지추가/삭제 툴바
  api/boards/
    route.ts               GET 목록
    [id]/route.ts          GET/PUT/DELETE 보드
lib/
  types.ts                 공유 데이터 계약
  store.ts                 저장 계층(Postgres / 로컬파일 자동선택)
  normalize.ts             입력 방어적 정규화
  graph.ts                 가지(자손) 계산
  format.ts                KST 날짜 포맷
```
