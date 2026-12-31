"""
verify_arrival.py — 회귀 채점기

DrawPattern.java 에 실제로 실려 있는 ARRIVAL_PATTERNS 를 읽어서
PROOF.md 가 주장하는 성질을 그대로 다시 검증한다.
패턴표를 손대면 이 스크립트가 깨지도록 하는 것이 목적이다.

실행:  python3 tools/draw-solver/verify_arrival.py
종료코드 0 = 통과, 1 = 실패
"""
import re
import sys
from collections import Counter
from itertools import combinations
from pathlib import Path

JAVA = (Path(__file__).resolve().parents[2]
        / "api/src/main/java/com/example/openrunapi/domain/draw/model/DrawPattern.java")

# PROOF.md 에서 증명한 값
N = 9
COURTS = 2
ROUNDS = 4
OPTIMAL_EXCESS = 14          # 완전탐색으로 12, 13 이 불가능함을 반증
EXPECTED_PLAYS = [4] * 5 + [3] * 4
EXPECTED_RESTS = [["9"], ["8"], ["7"], ["6"]]


def parse_variants(text: str):
    block = text[text.index("ARRIVAL_PATTERNS"):text.index("ARRIVAL_RESTS")]
    found = re.findall(r"List\.of\(((?:\s*\"\d+:\d+\",?)+)\s*\)", block)
    return [re.findall(r"\"(\d+:\d+)\"", f) for f in found]


def score(games):
    partners, encounters, plays = Counter(), Counter(), Counter()
    for g in games:
        a, b = g.split(":")
        partners[frozenset(a)] += 1
        partners[frozenset(b)] += 1
        for p in a + b:
            plays[p] += 1
        for x, y in combinations(list(a + b), 2):
            encounters[frozenset((x, y))] += 1
    return dict(
        partner_repeat=sum(c - 1 for c in partners.values() if c > 1),
        excess=sum(c - 1 for c in encounters.values() if c > 1),
        plays=[plays[str(i)] for i in range(1, N + 1)],
        pairs_met=len(encounters),
    )


def rests(games):
    everyone = {str(i) for i in range(1, N + 1)}
    out = []
    for r in range(ROUNDS):
        playing = set()
        for g in games[r * COURTS:(r + 1) * COURTS]:
            playing |= set(g.replace(":", ""))
        out.append(sorted(everyone - playing))
    return out


def main() -> int:
    variants = parse_variants(JAVA.read_text(encoding="utf-8"))
    if not variants:
        print(f"FAIL: {JAVA} 에서 ARRIVAL_PATTERNS 를 읽지 못했습니다.")
        return 1

    failures = []
    print(f"ARRIVAL_PATTERNS 변형 {len(variants)}개 검증 (N={N}, {COURTS}코트)\n")
    for i, games in enumerate(variants, 1):
        s = score(games)
        r = rests(games)
        problems = []
        if len(games) != ROUNDS * COURTS:
            problems.append(f"게임 수 {len(games)} != {ROUNDS * COURTS}")
        if s["partner_repeat"] != 0:
            problems.append(f"파트너 중복 {s['partner_repeat']} != 0")
        if s["excess"] != OPTIMAL_EXCESS:
            problems.append(f"조우 초과 {s['excess']} != {OPTIMAL_EXCESS}")
        if s["plays"] != EXPECTED_PLAYS:
            problems.append(f"게임수 분포 {s['plays']} != {EXPECTED_PLAYS}")
        if r != EXPECTED_RESTS:
            problems.append(f"휴식 {r} != {EXPECTED_RESTS}")

        mark = "ok  " if not problems else "FAIL"
        print(f"  [{mark}] 변형 {i}: 파트너중복 {s['partner_repeat']}, "
              f"조우초과 {s['excess']}, 만난 쌍 {s['pairs_met']}/{N*(N-1)//2}, "
              f"휴식 {[x[0] for x in r]}")
        for p in problems:
            print(f"         - {p}")
            failures.append((i, p))

    distinct = len({tuple(v) for v in variants})
    if distinct != len(variants):
        failures.append((0, f"중복된 변형이 있습니다 ({distinct}/{len(variants)} 고유)"))
        print(f"\n  [FAIL] 중복된 변형: 고유 {distinct}개 / 전체 {len(variants)}개")

    print()
    if failures:
        print(f"실패 {len(failures)}건")
        return 1
    print(f"전부 통과 — {len(variants)}개 변형 모두 파트너중복 0, 조우초과 {OPTIMAL_EXCESS}(최적), "
          f"게임수 4x5+3x4, 휴식 9->8->7->6")
    return 0


if __name__ == "__main__":
    sys.exit(main())
