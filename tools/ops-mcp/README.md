# openrun ops MCP

운영 상태를 조회하는 MCP 서버. **전부 읽기 전용이다.**

`kubectl exec … psql`, `kubectl get pods`, `gh run list` 를 손으로 반복하던 걸 도구로 묶었다.

## 읽기 전용을 어떻게 보장하나

**코드가 아니라 Postgres 가 강제한다.** 전용 역할 `mcp_ro` 로만 붙는다.

```
슈퍼유저 f · DB생성 f · 역할생성 f · RLS우회 f
public 38개 테이블: SELECT 38 / INSERT 0 / UPDATE 0 / DELETE 0 / TRUNCATE 0
스키마·DB 에 CREATE 권한 없음
역할 기본값: default_transaction_read_only=on, statement_timeout=15s
```

그래서 server.py 에 버그가 있든 누가 프롬프트로 DELETE 를 시키든 쓰기가 물리적으로 불가능하다.
`_looks_readonly()` 는 보안 장치가 아니라 더 친절한 오류 메시지를 주기 위한 것이다. **그것만 믿으면 안 된다.**

권한을 다시 확인하려면:

```sql
SELECT count(*) FILTER (WHERE has_table_privilege('mcp_ro', c.oid, 'INSERT')) AS 쓰기가능
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind='r';   -- 0 이어야 한다
```

## 도구

| 도구 | 설명 |
|---|---|
| `sql` | 읽기 전용 SQL. `db` 는 `prod`(기본) 또는 `dev` |
| `tables` | public 테이블 목록, 크기순 |
| `describe_table` | 컬럼·인덱스·제약 |
| `pods` | 파드 상태. 기본은 완료된 크론잡 파드 제외 |
| `deployments` | 디플로이먼트 상태 |
| `pod_logs` | 파드 로그 |
| `deploys` | 최근 GitHub Actions 배포 이력 |
| `batch` | 배치 실행 이력. 시각은 KST 변환 |

## 접속 경로

DB 는 `127.0.0.1:15432` 로 붙는다. systemd `postgresql-forward.service` 가 k8s 의
`postgres-service` 를 그 포트로 포워딩하고 있다. 포워드가 죽으면 DB 도구가 전부 실패한다.

```bash
systemctl status postgresql-forward
```

## 설정

환경변수로 바꿀 수 있다. 기본값은 server.py 상단 참조.

| 변수 | 기본값 |
|---|---|
| `OPS_MCP_PW_FILE` | `/home/ubuntu/openrun/.ops-mcp-db.pw` |
| `OPS_MCP_DB_HOST` / `OPS_MCP_DB_PORT` | `127.0.0.1` / `15432` |
| `OPS_MCP_DB_USER` | `mcp_ro` |
| `OPS_MCP_NAMESPACE` | `openrun` |
| `OPS_MCP_REPO` | `/home/ubuntu/openrun/repos` |

**비밀번호 파일은 저장소 밖에 있고 커밋하지 않는다** (`chmod 600`).

## 실행

```bash
cd tools/ops-mcp && uv run python server.py   # stdio
```
