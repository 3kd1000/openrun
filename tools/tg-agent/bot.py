"""
텔레그램으로 openrun 작업을 지시하는 에이전트 비서.

흐름
----
폰에서 텔레그램으로 프롬프트를 보내면 이 서버의 Claude Code 가 develop 에서
작업하고(수정·타입체크·빌드·테스트·커밋·푸시), 결과를 돌려준다.
production 배포는 돌아온 메시지의 버튼을 눌러야만 나간다.

보안 경계
---------
1. **허용 목록이 유일한 진짜 경계다.** TG_ALLOWED_USER_ID 와 다른 발신자는
   조용히 버린다. 봇 토큰이 새면 그 사람이 이 서버에서 셸을 얻는 것과 같다.
   토큰 관리가 곧 서버 보안이다.

2. **운영 배포는 에이전트가 할 수 없다.** 머지와 푸시는 봇이 버튼 콜백에서
   직접 수행한다. 에이전트에게는 production 이 들어간 git push/checkout 을
   --disallowed-tools 로 막아 둔다. `git push origin develop:production` 처럼
   돌려 쓰는 형태도 문자열에 production 이 들어가므로 함께 걸린다.
   프롬프트로 "배포해줘" 라고 해도 에이전트 쪽 경로로는 나가지 않는다.

3. 인바운드 포트를 열지 않는다. 롱폴링이라 서버가 텔레그램으로 나가기만 한다.
   OCI 보안목록이나 Cloudflare 터널을 건드릴 필요가 없다.

솔직한 한계
-----------
2번은 **사고를 막는 장치이지 적대적 공격을 막는 장치가 아니다.** 에이전트는
셸을 쓸 수 있으니 원격 이름을 새로 추가하는 식으로 우회할 여지가 남는다.
완전한 보장은 GitHub 에서 production 브랜치 푸시를 제한해야 얻어진다.
README 의 "더 단단히 하려면" 참고.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import secrets
import shlex
import subprocess
import time
from dataclasses import dataclass, field
from pathlib import Path

import httpx

# ─────────────────────────────── 설정 ────────────────────────────────

ENV_FILE = Path(os.environ.get("TG_AGENT_ENV", "/home/ubuntu/openrun/.tg-agent.env"))
REPO = Path(os.environ.get("TG_AGENT_REPO", "/home/ubuntu/openrun/repos"))
WORK_BRANCH = os.environ.get("TG_AGENT_BRANCH", "develop")
DEPLOY_BRANCH = os.environ.get("TG_AGENT_DEPLOY_BRANCH", "production")
BUDGET_USD = float(os.environ.get("TG_AGENT_BUDGET_USD", "5"))
AGENT_TIMEOUT = int(os.environ.get("TG_AGENT_TIMEOUT", "2400"))  # 40분


def load_env() -> dict[str, str]:
    """KEY=VALUE 형식. 저장소 밖에 두고 600 으로 둔다."""
    out: dict[str, str] = {}
    for line in ENV_FILE.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            out[k.strip()] = v.strip()
    return out


CFG = load_env()
TOKEN = CFG["TG_BOT_TOKEN"]
ALLOWED_USER = int(CFG["TG_ALLOWED_USER_ID"])
API = f"https://api.telegram.org/bot{TOKEN}"

# 에이전트가 운영에 직접 푸시하지 못하게 한다. 배포는 봇이 버튼으로만 한다.
DISALLOWED = [
    f"Bash(git push*{DEPLOY_BRANCH}*)",
    f"Bash(git checkout {DEPLOY_BRANCH}*)",
    f"Bash(git switch {DEPLOY_BRANCH}*)",
    "Bash(gh workflow run*)",
    "Bash(kubectl delete*)",
    "Bash(kubectl apply*)",
    "Bash(helm *)",
]

SYSTEM_SUFFIX = (
    f"텔레그램으로 받은 지시를 {REPO} 에서 수행합니다. 작업 브랜치는 {WORK_BRANCH} 입니다. "
    f"{DEPLOY_BRANCH} 브랜치로는 절대 머지하거나 푸시하지 않습니다 — 운영 배포는 "
    "사용자가 텔레그램 버튼으로 직접 승인합니다. "
    "코드를 고쳤으면 반드시 타입체크·빌드·테스트를 돌려 결과를 보고하고, "
    "통과했으면 커밋하고 develop 에 푸시하세요. "
    "마지막 답변에는 무엇을 바꿨고 검증 결과가 어땠는지 간결하게 적으세요."
)

HELP = f"""openrun 에이전트 비서

그냥 하고 싶은 걸 메시지로 보내세요. {WORK_BRANCH} 에서 작업하고 결과를 알려드립니다.

앞 대화를 이어갑니다. 주제가 바뀌면 /new 로 비우세요.

/new      맥락 비우고 새로 시작
/status   브랜치·커밋·파드 상태
/deploy   {WORK_BRANCH} → {DEPLOY_BRANCH} 배포 (버튼 확인)
/cancel   진행 중인 작업 중단
/help     이 도움말

운영 배포는 버튼을 눌러야만 나갑니다."""


# ─────────────────────────────── 상태 ────────────────────────────────


@dataclass
class State:
    proc: asyncio.subprocess.Process | None = None
    running_chat: int | None = None
    deploy_nonces: dict[str, float] = field(default_factory=dict)
    # 직전 에이전트 세션. 채팅처럼 쓰려면 "방금 그거 색만 바꿔줘" 가 되어야 한다.
    # /new 로 비운다.
    session_id: str | None = None


ST = State()


# ───────────────────────────── 텔레그램 ──────────────────────────────


class Tg:
    def __init__(self, client: httpx.AsyncClient) -> None:
        self.c = client

    async def call(self, method: str, **params):
        try:
            r = await self.c.post(f"{API}/{method}", json=params, timeout=70)
            return r.json()
        except Exception as e:  # noqa: BLE001 - 네트워크 끊김으로 봇이 죽으면 안 된다
            print(f"[tg] {method} 실패: {e}", flush=True)
            return {"ok": False}

    async def send(self, chat: int, text: str, buttons: list | None = None) -> int | None:
        p: dict = {"chat_id": chat, "text": _clip(text), "disable_web_page_preview": True}
        if buttons:
            p["reply_markup"] = {"inline_keyboard": buttons}
        r = await self.call("sendMessage", **p)
        return r.get("result", {}).get("message_id") if r.get("ok") else None

    async def edit(self, chat: int, mid: int, text: str, buttons: list | None = None):
        p: dict = {"chat_id": chat, "message_id": mid, "text": _clip(text),
                   "disable_web_page_preview": True}
        if buttons is not None:
            p["reply_markup"] = {"inline_keyboard": buttons}
        await self.call("editMessageText", **p)

    async def answer_cb(self, cb_id: str, text: str = ""):
        await self.call("answerCallbackQuery", callback_query_id=cb_id, text=text)


def _clip(s: str, limit: int = 3900) -> str:
    """텔레그램 메시지 길이 제한. 앞뒤를 남기고 가운데를 자른다."""
    s = s or "(내용 없음)"
    if len(s) <= limit:
        return s
    head, tail = limit // 2, limit // 2 - 40
    return f"{s[:head]}\n\n…(가운데 {len(s) - head - tail}자 생략)…\n\n{s[-tail:]}"


# ──────────────────────────── 셸 유틸 ──────────────────────────────


async def sh(*args: str, cwd: Path = REPO, timeout: int = 120) -> tuple[int, str]:
    p = await asyncio.create_subprocess_exec(
        *args, cwd=str(cwd),
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT,
    )
    try:
        out, _ = await asyncio.wait_for(p.communicate(), timeout=timeout)
    except asyncio.TimeoutError:
        p.kill()
        return 124, f"시간 초과({timeout}초)"
    return p.returncode or 0, out.decode(errors="replace").strip()


async def git(*args: str, timeout: int = 120) -> tuple[int, str]:
    return await sh("git", *args, timeout=timeout)


# ───────────────────────────── 기능 ───────────────────────────────


async def cmd_status(tg: Tg, chat: int):
    _, branch = await git("rev-parse", "--abbrev-ref", "HEAD")
    _, last = await git("log", "--oneline", "-3")
    _, dirty = await git("status", "--short")
    _, ahead = await git("rev-list", "--count", f"origin/{DEPLOY_BRANCH}..{WORK_BRANCH}")
    _, pods = await sh("kubectl", "get", "pods", "-n", "openrun",
                       "--field-selector", "status.phase!=Succeeded",
                       "--no-headers", "-o",
                       "custom-columns=NAME:.metadata.name,READY:.status.containerStatuses[0].ready,AGE:.metadata.creationTimestamp")
    lines = [
        f"브랜치: {branch}",
        f"작업트리: {'깨끗함' if not dirty else dirty[:300]}",
        f"{DEPLOY_BRANCH} 에 안 나간 커밋: {ahead}개",
        "",
        "최근 커밋:", last,
        "",
        "파드:", pods[:800],
    ]
    await tg.send(chat, "\n".join(lines))


async def run_agent(tg: Tg, chat: int, prompt: str):
    """Claude Code 를 헤드리스로 돌리고 진행 상황을 메시지 하나에 갱신한다."""
    if ST.proc is not None:
        await tg.send(chat, "이미 작업이 돌고 있습니다. /cancel 로 중단하거나 끝날 때까지 기다려 주세요.")
        return

    # 작업 전에 브랜치를 맞춘다. 더러우면 손대지 않는다 — 사람이 하던 작업을 덮을 수 있다.
    _, dirty = await git("status", "--short")
    if dirty:
        await tg.send(chat, f"작업트리가 깨끗하지 않아 시작하지 않습니다.\n\n{dirty[:800]}")
        return
    rc, out = await git("checkout", WORK_BRANCH)
    if rc != 0:
        await tg.send(chat, f"{WORK_BRANCH} 체크아웃 실패:\n{out[:800]}")
        return

    resumed = ST.session_id
    head = "이어서 작업…" if resumed else "작업 시작…"
    mid = await tg.send(chat, f"{head}\n\n> {prompt[:300]}")
    started = time.time()

    args = [
        "claude", "-p", prompt,
        "--output-format", "stream-json", "--verbose",
        "--permission-mode", "bypassPermissions",
        "--max-budget-usd", str(BUDGET_USD),
        "--append-system-prompt", SYSTEM_SUFFIX,
    ]
    if resumed:
        args += ["--resume", resumed]
    for d in DISALLOWED:
        args += ["--disallowed-tools", d]

    ST.proc = await asyncio.create_subprocess_exec(
        *args, cwd=str(REPO),
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
    )
    ST.running_chat = chat

    steps: list[str] = []
    final = ""
    cost = 0.0
    denials: list[str] = []
    last_edit = 0.0

    async def pump():
        nonlocal final, cost, last_edit
        assert ST.proc and ST.proc.stdout
        async for raw in ST.proc.stdout:
            try:
                ev = json.loads(raw.decode(errors="replace"))
            except Exception:
                continue
            t = ev.get("type")
            if t == "assistant":
                for c in ev.get("message", {}).get("content", []):
                    if c.get("type") == "tool_use":
                        steps.append(_describe_tool(c))
                    elif c.get("type") == "text" and c.get("text", "").strip():
                        steps.append("· " + c["text"].strip().splitlines()[0][:90])
            elif t == "result":
                final = ev.get("result") or ""
                cost = ev.get("total_cost_usd") or 0.0
                if ev.get("session_id"):
                    ST.session_id = ev["session_id"]
                # 막힌 도구가 있으면 숨기지 않고 보고한다. 에이전트가 운영 배포를
                # 시도했는지를 사람이 알아야 한다.
                for d in ev.get("permission_denials") or []:
                    cmd = (d.get("tool_input") or {}).get("command") or d.get("tool_name")
                    denials.append(str(cmd)[:90])
                if ev.get("subtype") != "success":
                    final = f"[{ev.get('subtype')}] {final}"
            now = time.time()
            if now - last_edit > 3 and mid:
                last_edit = now
                tail = "\n".join(steps[-12:])
                await tg.edit(chat, mid,
                              f"작업 중… {int(now - started)}초\n\n> {prompt[:200]}\n\n{tail}")

    try:
        await asyncio.wait_for(pump(), timeout=AGENT_TIMEOUT)
        await ST.proc.wait()
    except asyncio.TimeoutError:
        ST.proc.kill()
        final = f"시간 초과({AGENT_TIMEOUT}초)로 중단했습니다."
    except asyncio.CancelledError:
        final = "사용자가 중단했습니다."
    finally:
        err = b""
        if ST.proc and ST.proc.stderr:
            try:
                err = await asyncio.wait_for(ST.proc.stderr.read(2000), timeout=5)
            except Exception:
                pass
        ST.proc = None
        ST.running_chat = None

    took = int(time.time() - started)
    _, branch = await git("rev-parse", "--abbrev-ref", "HEAD")
    _, ahead = await git("rev-list", "--count", f"origin/{DEPLOY_BRANCH}..{WORK_BRANCH}")
    _, last = await git("log", "--oneline", "-1")

    body = [
        f"완료 · {took}초 · ${cost:.2f}",
        "",
        final or "(결과 없음)",
        "",
        f"브랜치 {branch} / 최근 커밋 {last}",
        f"{DEPLOY_BRANCH} 에 안 나간 커밋 {ahead}개",
    ]
    if denials:
        body += ["", "차단된 명령:"] + [f"  ✗ {d}" for d in denials[:6]]
    if err.strip():
        body += ["", f"stderr: {err.decode(errors='replace')[:400]}"]

    buttons = None
    if ahead.isdigit() and int(ahead) > 0:
        nonce = secrets.token_urlsafe(8)
        ST.deploy_nonces[nonce] = time.time()
        buttons = [[
            {"text": f"{DEPLOY_BRANCH} 배포", "callback_data": f"dep:{nonce}"},
            {"text": "나중에", "callback_data": "nope"},
        ]]
    if mid:
        await tg.edit(chat, mid, "\n".join(body), buttons)
    else:
        await tg.send(chat, "\n".join(body), buttons)


def _describe_tool(c: dict) -> str:
    name = c.get("name", "?")
    inp = c.get("input", {}) or {}
    if name == "Bash":
        return f"$ {str(inp.get('command', ''))[:90]}"
    for k in ("file_path", "path", "pattern", "query"):
        if k in inp:
            return f"{name}: {str(inp[k])[:80]}"
    return name


async def offer_deploy(tg: Tg, chat: int):
    _, ahead = await git("rev-list", "--count", f"origin/{DEPLOY_BRANCH}..{WORK_BRANCH}")
    if ahead == "0":
        await tg.send(chat, f"{DEPLOY_BRANCH} 에 나갈 커밋이 없습니다.")
        return
    _, log = await git("log", "--oneline", f"origin/{DEPLOY_BRANCH}..{WORK_BRANCH}")
    _, stat = await git("diff", "--stat", f"origin/{DEPLOY_BRANCH}..{WORK_BRANCH}")
    nonce = secrets.token_urlsafe(8)
    ST.deploy_nonces[nonce] = time.time()
    await tg.send(
        chat,
        f"{DEPLOY_BRANCH} 로 내보낼 커밋 {ahead}개\n\n{log[:1200]}\n\n{stat[-900:]}",
        [[{"text": "배포", "callback_data": f"dep:{nonce}"},
          {"text": "취소", "callback_data": "nope"}]],
    )


async def do_deploy(tg: Tg, chat: int):
    """버튼 콜백에서만 호출된다. 에이전트는 이 경로를 탈 수 없다."""
    mid = await tg.send(chat, "배포 시작…")

    async def say(s: str):
        if mid:
            await tg.edit(chat, mid, s)

    _, dirty = await git("status", "--short")
    if dirty:
        await say(f"작업트리가 깨끗하지 않아 배포하지 않습니다.\n\n{dirty[:600]}")
        return

    steps = ["배포 시작…"]
    for args, label in [
        (("fetch", "origin"), "fetch"),
        (("checkout", DEPLOY_BRANCH), f"{DEPLOY_BRANCH} 체크아웃"),
        (("merge", "--ff-only", f"origin/{DEPLOY_BRANCH}"), "원격 반영"),
        (("merge", "--no-ff", WORK_BRANCH, "-m",
          f"Merge {WORK_BRANCH} into {DEPLOY_BRANCH} (텔레그램 승인)"), "머지"),
        (("push", "origin", DEPLOY_BRANCH), "푸시"),
    ]:
        rc, out = await git(*args, timeout=180)
        if rc != 0:
            steps.append(f"실패: {label}\n{out[:600]}")
            await git("checkout", WORK_BRANCH)
            await say("\n".join(steps))
            return
        steps.append(f"완료: {label}")
        await say("\n".join(steps))

    await git("checkout", WORK_BRANCH)
    steps.append(f"{WORK_BRANCH} 로 복귀")
    steps.append("")
    steps.append("CI 확인 중…")
    await say("\n".join(steps))

    rc, out = await sh("gh", "run", "list", "--branch", DEPLOY_BRANCH, "--limit", "1",
                       "--json", "databaseId", "--jq", ".[0].databaseId", timeout=60)
    run_id = out.strip() if rc == 0 else ""
    if run_id.isdigit():
        await sh("gh", "run", "watch", run_id, "--exit-status", "--interval", "20", timeout=1800)
        _, res = await sh("gh", "run", "view", run_id, "--json", "status,conclusion,jobs",
                          "--jq", '.status + " / " + (.conclusion // "-") + "\\n" + (.jobs[] | .name + ": " + .conclusion)',
                          timeout=60)
        steps.append(res[:700])
    else:
        steps.append("CI 실행을 찾지 못했습니다. 직접 확인해 주세요.")

    _, pods = await sh("kubectl", "get", "pods", "-n", "openrun", "--no-headers",
                       "--field-selector", "status.phase!=Succeeded", timeout=60)
    steps += ["", pods[:700]]
    await say("\n".join(steps))


# ───────────────────────────── 루프 ───────────────────────────────


async def handle_message(tg: Tg, msg: dict):
    chat = msg["chat"]["id"]
    text = (msg.get("text") or "").strip()
    if not text:
        return
    if text.startswith("/start") or text.startswith("/help"):
        await tg.send(chat, HELP)
    elif text.startswith("/status"):
        await cmd_status(tg, chat)
    elif text.startswith("/deploy"):
        await offer_deploy(tg, chat)
    elif text.startswith("/new"):
        ST.session_id = None
        await tg.send(chat, "새 대화로 시작합니다. 이전 맥락은 잊습니다.")
    elif text.startswith("/cancel"):
        if ST.proc:
            ST.proc.kill()
            await tg.send(chat, "중단 요청했습니다.")
        else:
            await tg.send(chat, "돌고 있는 작업이 없습니다.")
    elif text.startswith("/"):
        await tg.send(chat, f"모르는 명령입니다.\n\n{HELP}")
    else:
        await run_agent(tg, chat, text)


async def handle_callback(tg: Tg, cb: dict):
    chat = cb["message"]["chat"]["id"]
    data = cb.get("data", "")
    if data.startswith("dep:"):
        nonce = data[4:]
        ts = ST.deploy_nonces.pop(nonce, None)
        if ts is None:
            await tg.answer_cb(cb["id"], "만료된 버튼입니다. /deploy 를 다시 쓰세요.")
            return
        if time.time() - ts > 3600:
            await tg.answer_cb(cb["id"], "1시간이 지나 만료됐습니다.")
            return
        await tg.answer_cb(cb["id"], "배포 시작")
        await do_deploy(tg, chat)
    else:
        await tg.answer_cb(cb["id"], "취소했습니다.")


async def main():
    print(f"텔레그램 에이전트 시작. 허용 사용자: {ALLOWED_USER}", flush=True)
    offset = 0
    async with httpx.AsyncClient() as client:
        tg = Tg(client)
        await tg.call("deleteWebhook", drop_pending_updates=True)
        while True:
            r = await tg.call("getUpdates", offset=offset, timeout=50,
                              allowed_updates=["message", "callback_query"])
            if not r.get("ok"):
                await asyncio.sleep(3)
                continue
            for u in r.get("result", []):
                offset = u["update_id"] + 1
                msg = u.get("message")
                cb = u.get("callback_query")
                sender = (msg or cb or {}).get("from", {}).get("id")
                # 허용 목록이 유일한 경계다. 그 외는 응답조차 하지 않는다.
                if sender != ALLOWED_USER:
                    print(f"[거부] user_id={sender}", flush=True)
                    continue
                try:
                    if msg:
                        await handle_message(tg, msg)
                    elif cb:
                        await handle_callback(tg, cb)
                except Exception as e:  # noqa: BLE001
                    print(f"[오류] {type(e).__name__}: {e}", flush=True)
                    chat = (msg or cb["message"])["chat"]["id"]
                    await tg.send(chat, f"처리 중 오류: {type(e).__name__}: {e}")


if __name__ == "__main__":
    asyncio.run(main())
