"""
내 텔레그램 user id 를 본인 봇으로 알아낸다.

@userinfobot 같은 제3자 봇은 자주 죽어 있고, 모르는 봇에 계정 정보를 넘길
이유도 없다. 이미 만든 내 봇에게 아무 메시지나 보내면 그 발신자 id 를 읽는다.

쓰는 법
  1) .tg-agent.env 에 TG_BOT_TOKEN 한 줄만 먼저 넣는다
  2) 텔레그램에서 내 봇을 찾아 아무 메시지나 보낸다
  3) uv run python whoami.py

토큰은 화면에 찍지 않는다.
"""
import json, os, sys, urllib.parse, urllib.request
from pathlib import Path

ENV = Path(os.environ.get("TG_AGENT_ENV", "/home/ubuntu/openrun/.tg-agent.env"))
if not ENV.exists():
    sys.exit(f"설정 파일이 없습니다: {ENV}")

cfg = {}
for line in ENV.read_text().splitlines():
    line = line.strip()
    if line and not line.startswith("#") and "=" in line:
        k, v = line.split("=", 1)
        cfg[k.strip()] = v.strip()

tok = cfg.get("TG_BOT_TOKEN")
if not tok:
    sys.exit("TG_BOT_TOKEN 이 설정 파일에 없습니다.")
if ":" not in tok:
    sys.exit("TG_BOT_TOKEN 형식이 이상합니다. BotFather 가 준 '숫자:문자열' 전체여야 합니다.")

def api(method, **p):
    url = f"https://api.telegram.org/bot{tok}/{method}"
    if p:
        url += "?" + urllib.parse.urlencode(p)
    with urllib.request.urlopen(url, timeout=30) as r:
        return json.load(r)

try:
    me = api("getMe")
except Exception as e:
    sys.exit(f"텔레그램 접속 실패: {e}\n토큰이 올바른지 확인하세요.")

if not me.get("ok"):
    sys.exit(f"토큰이 거부됐습니다: {me.get('description')}")
b = me["result"]
print(f"봇 확인됨: @{b.get('username')}  (봇 id {b.get('id')} — 이건 내 user id 가 아니다)")
print()

upd = api("getUpdates", timeout=0)
senders = {}
for u in upd.get("result", []):
    m = u.get("message") or u.get("edited_message") or {}
    f = m.get("from")
    if f and not f.get("is_bot"):
        senders[f["id"]] = f

if not senders:
    print("아직 받은 메시지가 없습니다.")
    print(f"텔레그램에서 @{b.get('username')} 를 열고 아무 메시지나 보낸 뒤 다시 실행하세요.")
    print("(봇을 처음 쓰면 /start 를 눌러야 대화가 열립니다)")
    sys.exit(1)

print("메시지를 보낸 사람:")
for uid, f in senders.items():
    name = " ".join(x for x in (f.get("first_name"), f.get("last_name")) if x)
    print(f"  user id {uid}   {name}  @{f.get('username') or '-'}")
print()
if len(senders) == 1:
    uid = next(iter(senders))
    print(f"설정 파일에 아래 줄을 추가하세요:\n\n  TG_ALLOWED_USER_ID={uid}\n")
