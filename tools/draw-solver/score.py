from itertools import combinations
from collections import Counter

SYM = "123456789" + "".join(chr(ord('A')+i) for i in range(26))

AA = {
 4:["12:34","24:13","41:32"],
 6:["12:34","15:46","23:56","14:25","24:36","16:35"],
 8:["12:34","56:78","13:57","24:68","37:48","15:26","16:38","25:47"],
 9:["12:34","56:78","19:57","23:68","49:38","15:26","17:89","36:45","24:79"],
 10:["12:34","56:78","23:6A","19:58","3A:45","27:89","4A:68","13:79","46:59","17:2A"],
 12:["12:34","56:78","9A:BC","19:8A","24:7C","35:6B","1C:7B","2A:68","39:45","1A:25","36:9C","47:8B"],
 16:["12:34","56:78","9A:BC","DE:FG","13:57","24:68","9B:DF","AC:EG","19:6E","2A:5D","3B:8G","4C:7F","1E:8B","2D:7C","69:3G","5A:4F"],
}

def analyze(n, games):
    partners, encounters, plays = Counter(), Counter(), Counter()
    for g in games:
        a, b = g.split(":")
        four = list(a+b)
        for p in four: plays[p] += 1
        partners[frozenset(a)] += 1
        partners[frozenset(b)] += 1
        for x, y in combinations(four, 2):
            encounters[frozenset((x, y))] += 1
    pr = sum(c-1 for c in partners.values() if c > 1)
    er = sum(c-1 for c in encounters.values() if c > 1)
    G = len(games)
    pairs = n*(n-1)//2
    # 하한: 게임당 파트너쌍 2개, 조우쌍 6개. 비둘기집.
    lb_p = max(0, 2*G - pairs)
    lb_e = max(0, 6*G - pairs)
    return dict(n=n, games=G, plays=sorted(plays.values(), reverse=True),
                partner_repeat=pr, partner_lb=lb_p,
                encounter_repeat=er, encounter_lb=lb_e, pairs=pairs)

print(f"{'N':>3} {'게임':>4} {'1인당':>10} {'파트너중복':>10} {'하한':>5} {'조우중복':>9} {'하한':>5} {'가능쌍':>6}")
for n in sorted(AA):
    r = analyze(n, AA[n])
    per = f"{min(r['plays'])}~{max(r['plays'])}"
    opt_p = "최적" if r['partner_repeat'] == r['partner_lb'] else ""
    opt_e = "최적" if r['encounter_repeat'] == r['encounter_lb'] else ""
    print(f"{n:>3} {r['games']:>4} {per:>10} {r['partner_repeat']:>8}{opt_p:>3} {r['partner_lb']:>5} {r['encounter_repeat']:>7}{opt_e:>3} {r['encounter_lb']:>5} {r['pairs']:>6}")
