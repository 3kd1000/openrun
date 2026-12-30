"""
openrun 운영 조회용 MCP 서버.

왜 만들었나
-----------
운영 상태를 확인할 때마다 `kubectl exec ... psql`, `kubectl get pods`,
`gh run watch` 를 손으로 반복했다. 그걸 도구로 묶은 것이다.

안전 설계
---------
**읽기 전용을 코드가 아니라 Postgres 가 강제한다.** 이 서버는 `mcp_ro`
역할로만 붙는데, 그 역할은 public 스키마 38개 테이블에 SELECT 만 있고
INSERT/UPDATE/DELETE/TRUNCATE 가 하나도 없다. 거기에 역할 기본값으로
`default_transaction_read_only=on` 이 걸려 있다.

따라서 이 파일에 버그가 있든, 누가 프롬프트로 DELETE 를 시키든 쓰기가
물리적으로 불가능하다. 아래 `_looks_readonly` 는 보안 장치가 아니라
사용자에게 더 친절한 오류를 주기 위한 것일 뿐이다. 그것만 믿으면 안 된다.
"""

from __future__ import annotations

import asyncio
import os
import re
import subprocess
from pathlib import Path
from typing import Literal

import psycopg
from mcp.server.mcpserver import MCPServer
from mcp.types import ToolAnnotations

# ─────────────────────────────── 설정 ────────────────────────────────

PW_FILE = Path(os.environ.get("OPS_MCP_PW_FILE", "/home/ubuntu/openrun/.ops-mcp-db.pw"))
DB_HOST = os.environ.get("OPS_MCP_DB_HOST", "127.0.0.1")
DB_PORT = int(os.environ.get("OPS_MCP_DB_PORT", "15432"))
DB_USER = os.environ.get("OPS_MCP_DB_USER", "mcp_ro")
NAMESPACE = os.environ.get("OPS_MCP_NAMESPACE", "openrun")
REPO_DIR = os.environ.get("OPS_MCP_REPO", "/home/ubuntu/openrun/repos")

# 짧은 이름 → 실제 DB 이름. 운영에 오타로 붙는 사고를 막으려고 화이트리스트로 둔다.
DATABASES = {"prod": "prod_db", "dev": "dev_db"}

MAX_ROWS = 500


def _password() -> str:
    return PW_FILE.read_text().strip()


# ─────────────────────────────── DB ────────────────────────────────

# 읽기 전용이 아닌 게 명백한 구문. 다시 말하지만 이건 안전장치가 아니라
# "DB 가 거부했습니다" 대신 무엇이 잘못됐는지 알려주려는 편의 기능이다.
_WRITE_RE = re.compile(
    r"^\s*(insert|update|delete|truncate|drop|alter|create|grant|revoke|copy|vacuum|reindex)\b",
    re.IGNORECASE,
)


def _looks_readonly(sql: str) -> bool:
    for statement in sql.split(";"):
        if statement.strip() and _WRITE_RE.match(statement):
            return False
    return True


def _connect(db: str) -> psycopg.Connection:
    if db not in DATABASES:
        raise ValueError(f"db 는 {list(DATABASES)} 중 하나여야 합니다. 받은 값: {db!r}")
    return psycopg.connect(
        host=DB_HOST,
        port=DB_PORT,
        user=DB_USER,
        password=_password(),
        dbname=DATABASES[db],
        connect_timeout=5,
    )


def _as_table(columns: list[str], rows: list[tuple]) -> str:
    """결과를 고정폭 표로. 마크다운보다 좁고 긴 값에 강하다."""
    if not rows:
        return "(행 없음)"
    cells = [[("" if v is None else str(v)) for v in r] for r in rows]
    widths = [
        max(len(c), max((len(row[i]) for row in cells), default=0))
        for i, c in enumerate(columns)
    ]
    widths = [min(w, 60) for w in widths]

    def line(vals: list[str]) -> str:
        out = []
        for v, w in zip(vals, widths):
            v = v if len(v) <= w else v[: w - 1] + "…"
            out.append(v.ljust(w))
        return "  ".join(out).rstrip()

    head = line(list(columns))
    sep = "  ".join("-" * w for w in widths)
    return "\n".join([head, sep] + [line(r) for r in cells])


def run_sql(query: str, db: str, limit: int) -> str:
    if not _looks_readonly(query):
        return (
            "읽기 전용 서버라 조회만 됩니다. "
            "(참고: mcp_ro 역할에는 쓰기 권한 자체가 없어 실행해도 DB 가 거부합니다)"
        )
    limit = max(1, min(limit, MAX_ROWS))
    with _connect(db) as conn, conn.cursor() as cur:
        cur.execute(query)  # type: ignore[arg-type]
        if cur.description is None:
            return "(반환할 결과가 없는 구문입니다)"
        cols = [d.name for d in cur.description]
        rows = cur.fetchmany(limit)
        more = cur.fetchone() is not None
    body = _as_table(cols, rows)
    note = f"\n\n…{limit}행까지만 보여줍니다. 더 있습니다." if more else ""
    return f"[{DATABASES[db]}] {len(rows)}행\n\n{body}{note}"


def list_tables(db: str) -> str:
    sql = """
        SELECT c.relname AS 테이블,
               c.reltuples::bigint AS 추정행수,
               pg_size_pretty(pg_total_relation_size(c.oid)) AS 크기
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r'
        ORDER BY pg_total_relation_size(c.oid) DESC
    """
    return run_sql(sql, db, MAX_ROWS)


def describe(table: str, db: str) -> str:
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", table):
        return f"테이블 이름이 올바르지 않습니다: {table!r}"
    with _connect(db) as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT column_name, data_type, is_nullable, column_default
            FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = %s
            ORDER BY ordinal_position
            """,
            (table,),
        )
        cols = cur.fetchall()
        if not cols:
            return f"public.{table} 테이블이 없습니다."
        out = [f"=== public.{table} 컬럼 ===",
               _as_table(["컬럼", "타입", "NULL허용", "기본값"], cols)]

        cur.execute(
            "SELECT indexname, indexdef FROM pg_indexes "
            "WHERE schemaname='public' AND tablename=%s ORDER BY indexname",
            (table,),
        )
        idx = cur.fetchall()
        if idx:
            out += ["", "=== 인덱스 ===", _as_table(["이름", "정의"], idx)]

        cur.execute(
            """
            SELECT conname, pg_get_constraintdef(oid)
            FROM pg_constraint
            WHERE conrelid = ('public.' || %s)::regclass
            ORDER BY contype, conname
            """,
            (table,),
        )
        con = cur.fetchall()
        if con:
            out += ["", "=== 제약 ===", _as_table(["이름", "정의"], con)]
    return "\n".join(out)


# ──────────────────────────── 운영 상태 ─────────────────────────────


def _sh(args: list[str], cwd: str | None = None, timeout: int = 30) -> str:
    try:
        p = subprocess.run(
            args, cwd=cwd, capture_output=True, text=True, timeout=timeout
        )
    except FileNotFoundError:
        return f"명령을 찾을 수 없습니다: {args[0]}"
    except subprocess.TimeoutExpired:
        return f"시간 초과({timeout}초): {' '.join(args)}"
    out = (p.stdout or "") + (p.stderr or "")
    return out.strip() or "(출력 없음)"


def get_pods(include_finished: bool = False) -> str:
    """기본은 돌고 있는 파드만. 크론잡이 남긴 Completed 파드가 목록을 뒤덮기 때문이다."""
    args = ["kubectl", "get", "pods", "-n", NAMESPACE, "-o", "wide"]
    if not include_finished:
        args += ["--field-selector", "status.phase!=Succeeded"]
    return _sh(args)


def get_deployments() -> str:
    return _sh(["kubectl", "get", "deploy", "-n", NAMESPACE])


def get_logs(pod: str, lines: int, since: str | None) -> str:
    if not re.fullmatch(r"[a-z0-9][a-z0-9.-]*", pod):
        return f"파드 이름이 올바르지 않습니다: {pod!r}"
    args = ["kubectl", "logs", "-n", NAMESPACE, pod, f"--tail={max(1, min(lines, 2000))}"]
    if since:
        if not re.fullmatch(r"\d+[smh]", since):
            return "since 는 10m, 2h, 30s 같은 형식이어야 합니다."
        args.append(f"--since={since}")
    return _sh(args, timeout=60)


def get_deploys(limit: int, branch: str) -> str:
    # --template 대신 --jq 를 쓴다. gh 의 Go 템플릿은 JSON 숫자를 float64 로 다뤄
    # 실행 ID 가 5.28e+10 처럼 지수 표기로 깨진다.
    return _sh(
        [
            "gh", "run", "list", "--branch", branch,
            "--limit", str(max(1, min(limit, 30))),
            "--json", "databaseId,name,status,conclusion,createdAt,displayTitle",
            "--jq",
            r'.[] | "\(.databaseId)  \(.status) \(.conclusion // "")  \(.name)  '
            r'\(.createdAt)  \(.displayTitle)"',
        ],
        cwd=REPO_DIR,
        timeout=60,
    )


def batch_history(limit: int) -> str:
    sql = f"""
        SELECT job_name AS 작업,
               status AS 상태,
               to_char(started_at + interval '9 hours', 'MM-DD HH24:MI') AS "시작(KST)",
               duration_ms AS ms,
               result_summary AS 결과,
               error_message AS 오류
        FROM batch_job_history
        ORDER BY started_at DESC
        LIMIT {max(1, min(limit, 100))}
    """
    return run_sql(sql, "prod", MAX_ROWS)


# ──────────────────────────── MCP 서버 ─────────────────────────────

mcp = MCPServer(
    name="openrun-ops",
    instructions=(
        "openrun 운영 조회 도구. 전부 읽기 전용이다. "
        "DB 조회는 sql/tables/describe, 쿠버네티스는 pods/deployments/logs, "
        "배포는 deploys, 배치 이력은 batch 를 쓴다. db 인자의 기본값은 prod(운영)다."
    ),
)

# 도구는 전부 async 다. psycopg 와 subprocess 는 동기라서 그대로 두면
# 이벤트 루프를 막아 버리고, 그 사이 들어온 요청이나 취소가 처리되지 않는다.
# 실제로 블로킹 상태에서 stdin 이 닫히면 응답을 못 돌려주는 걸 확인했다.
RO = ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False)
Db = Literal["prod", "dev"]


@mcp.tool(annotations=RO, description=(
    "openrun DB에 읽기 전용 SQL을 실행한다. mcp_ro 역할로 붙으며 그 역할에는 "
    "쓰기 권한이 없어 조회만 가능하다."
))
async def sql(query: str, db: Db = "prod", limit: int = 200) -> str:
    """SELECT 문을 실행하고 결과를 표로 돌려준다."""
    return await asyncio.to_thread(run_sql, query, db, limit)


@mcp.tool(annotations=RO)
async def tables(db: Db = "prod") -> str:
    """public 스키마 테이블을 크기순으로 나열한다."""
    return await asyncio.to_thread(list_tables, db)


@mcp.tool(annotations=RO)
async def describe_table(table: str, db: Db = "prod") -> str:
    """테이블의 컬럼·인덱스·제약을 보여준다."""
    return await asyncio.to_thread(describe, table, db)


@mcp.tool(annotations=RO)
async def pods(include_finished: bool = False) -> str:
    """openrun 네임스페이스의 파드 상태. 기본은 완료된 크론잡 파드를 뺀다."""
    return await asyncio.to_thread(get_pods, include_finished)


@mcp.tool(annotations=RO)
async def deployments() -> str:
    """openrun 네임스페이스의 디플로이먼트 상태를 보여준다."""
    return await asyncio.to_thread(get_deployments)


@mcp.tool(annotations=RO)
async def pod_logs(pod: str, lines: int = 100, since: str | None = None) -> str:
    """파드 로그를 본다. since 는 10m, 2h 같은 상대 시간."""
    return await asyncio.to_thread(get_logs, pod, lines, since)


@mcp.tool(annotations=RO)
async def deploys(limit: int = 5, branch: str = "production") -> str:
    """최근 GitHub Actions 배포 이력을 보여준다."""
    return await asyncio.to_thread(get_deploys, limit, branch)


@mcp.tool(annotations=RO)
async def batch(limit: int = 10) -> str:
    """최근 배치 실행 이력. 시각은 KST로 변환해서 보여준다."""
    return await asyncio.to_thread(batch_history, limit)


if __name__ == "__main__":
    mcp.run()
