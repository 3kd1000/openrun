# openrun 텔레그램 에이전트 비서

폰에서 텔레그램으로 프롬프트를 보내면 이 서버의 Claude Code 가 `develop` 에서 작업하고
결과를 돌려준다. **운영 배포는 돌아온 메시지의 버튼을 눌러야만 나간다.**

## 왜 이렇게 설계했나

### 인바운드 포트를 열지 않는다

롱폴링(`getUpdates`)이라 서버가 텔레그램으로 **나가기만** 한다.
OCI 보안목록, Cloudflare 터널, 방화벽 어느 것도 건드리지 않는다.
여기는 실사용자가 쓰는 서버라 공격면을 늘리지 않는 게 중요하다.

### 허용 목록이 유일한 진짜 보안 경계다

`TG_ALLOWED_USER_ID` 와 다른 발신자는 응답조차 하지 않고 버린다.

**봇 토큰이 새면 그 사람이 이 서버에서 셸을 얻는 것과 같다.** 에이전트는 코드를 고치고
명령을 실행할 수 있으므로, 토큰 관리가 곧 서버 보안이다. 토큰은 저장소 밖
`/home/ubuntu/openrun/.tg-agent.env` 에 `600` 으로 둔다.

### 운영 배포는 에이전트가 할 수 없다

머지와 푸시는 **봇이 버튼 콜백에서 직접** 한다. 에이전트는 그 경로를 탈 수 없다.
추가로 아래를 `--disallowed-tools` 로 막는다.

```
Bash(git push*production*)      Bash(git checkout production*)
Bash(git switch production*)    Bash(gh workflow run*)
Bash(kubectl delete*)           Bash(kubectl apply*)
Bash(helm *)
```

`git push origin develop:production` 처럼 돌려 쓰는 형태도 문자열에 `production` 이
들어가므로 함께 걸린다.

왜 이 게이트를 남겼나: 타입체크·빌드·테스트가 전부 통과해도 화면은 이상할 수 있다.
실제로 어워드 뱃지 작업은 테스트 74개를 통과한 채 세 번 배포됐고, 세 번 다 실기기로
보고 나서야 문제를 알았다. **"테스트 통과 = 배포 가능" 이 성립하지 않는다.**

## 한계 — 솔직하게

위 2번은 **사고를 막는 장치이지 적대적 공격을 막는 장치가 아니다.**
에이전트는 셸을 쓸 수 있으니 원격을 새로 추가하는 식으로 우회할 여지가 남는다.

### 더 단단히 하려면

GitHub 쪽에서 막아야 진짜 보장이 된다. Settings → Rules → Rulesets 에서
`production` 브랜치에 푸시 제한을 걸고, 배포는 PR 승인으로만 되게 하는 방법.
지금은 혼자 쓰는 저장소라 걸지 않았다.

## 준비물

1. **봇 토큰** — 텔레그램에서 [@BotFather](https://t.me/BotFather) 에게 `/newbot`
2. **본인 user id** — [@userinfobot](https://t.me/userinfobot) 에게 아무 메시지

두 값을 `.tg-agent.env` 에 넣는다. **채팅창에 붙여넣지 말 것** — 대화 기록이 디스크에
평문으로 남는다.

```bash
cat > /home/ubuntu/openrun/.tg-agent.env <<'EOF'
TG_BOT_TOKEN=여기에토큰
TG_ALLOWED_USER_ID=여기에숫자
EOF
chmod 600 /home/ubuntu/openrun/.tg-agent.env
```

## 설치

```bash
sudo cp tools/tg-agent/systemd/openrun-tg-agent.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now openrun-tg-agent
journalctl -u openrun-tg-agent -f
```

## 쓰는 법

| 보내는 것 | 하는 일 |
|---|---|
| 아무 문장 | `develop` 에서 작업. 수정·타입체크·빌드·테스트·커밋·푸시 |
| `/new` | 대화 맥락을 비우고 새로 시작 |
| `/status` | 브랜치·작업트리·안 나간 커밋·파드 |
| `/deploy` | 나갈 커밋 목록을 보여주고 배포 버튼 |
| `/cancel` | 진행 중인 작업 중단 |

`/` 로 시작하지 않는 메시지는 전부 에이전트에게 간다.
**앞 대화를 이어간다**(`--resume`). 채팅으로 쓰는 도구라 "방금 그거 색만
바꿔줘" 가 되어야 하기 때문이다. 주제가 바뀌면 `/new` 로 비운다 — 안 비우면
쌓인 맥락만큼 토큰을 계속 쓴다.

작업이 끝나면 `develop` 에 안 나간 커밋이 있을 때 **배포 버튼**이 함께 온다.
버튼은 1시간 뒤 만료되고, 한 번 쓰면 사라진다(같은 버튼 두 번 눌러 두 번 배포되는 것 방지).

작업트리가 깨끗하지 않으면 시작하지 않는다. 사람이 하던 작업을 덮을 수 있기 때문이다.

## 비용

Claude Code 호출은 공짜가 아니다. 한 마디짜리 프롬프트도 $0.17 정도 나온다.
`TG_AGENT_BUDGET_USD`(기본 5)로 한 번 실행의 상한을 건다.

## 설정

| 변수 | 기본값 |
|---|---|
| `TG_AGENT_ENV` | `/home/ubuntu/openrun/.tg-agent.env` |
| `TG_AGENT_REPO` | `/home/ubuntu/openrun/repos` |
| `TG_AGENT_BRANCH` | `develop` |
| `TG_AGENT_DEPLOY_BRANCH` | `production` |
| `TG_AGENT_BUDGET_USD` | `5` |
| `TG_AGENT_TIMEOUT` | `2400` (40분) |

## 주의

이 봇과 데스크톱 Claude Code 세션은 **같은 작업트리를 공유한다.**
둘이 동시에 작업하면 서로를 덮는다. 봇은 더러운 트리에서 시작하지 않지만,
돌고 있는 중에 데스크톱에서 같은 파일을 고치면 막아 주지 못한다.
