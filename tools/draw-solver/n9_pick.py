from itertools import combinations
from collections import Counter
import json, random

N,ROUNDS,OPT = 9,4,14
REST=[{9},{8},{7},{6}]
IDX={p:i for i,p in enumerate(combinations(range(1,N+1),2))}
def bit(a,b): return 1<<IDX[(min(a,b),max(a,b))]

def score(games):
    enc=Counter(); par=Counter(); plays=Counter()
    for g in games:
        a,b=g.split(":")
        par[frozenset(a)]+=1; par[frozenset(b)]+=1
        for p in a+b: plays[p]+=1
        for x,y in combinations(list(a+b),2): enc[frozenset((x,y))]+=1
    return (sum(c-1 for c in par.values() if c>1),
            sum(c-1 for c in enc.values() if c>1),
            [plays[str(i)] for i in range(1,N+1)],
            len(enc))

def ropts(ps):
    ps=sorted(ps); out=[]; first=ps[0]
    for trio in combinations([p for p in ps if p!=first],3):
        g1=(first,)+trio; g2=tuple(p for p in ps if p not in g1)
        def teams(g):
            a=g[0]; return [((a,b),tuple(x for x in g if x not in (a,b))) for b in g[1:]]
        for t1 in teams(g1):
            for t2 in teams(g2):
                pm=em=0; d=[]
                for ta,tb in (t1,t2):
                    pm|=bit(*ta)|bit(*tb)
                    for x,y in combinations(list(ta)+list(tb),2): em|=bit(x,y)
                    d.append((ta,tb))
                out.append((pm,em,tuple(d)))
    return out
OPTS=[ropts([p for p in range(1,N+1) if p not in REST[r]]) for r in range(ROUNDS)]

sols=[]
CAP=400000
def dfs(r,pu,eu,cost,acc):
    if len(sols)>=CAP: return
    if r==ROUNDS:
        if cost==OPT: sols.append(tuple(acc))
        return
    for pm,em,d in OPTS[r]:
        if pu&pm: continue
        c=bin(eu&em).count("1")
        if cost+c>OPT: continue
        acc.append(d); dfs(r+1,pu|pm,eu|em,cost+c,acc); acc.pop()
dfs(0,0,0,0,[])
S="123456789"
def fmt(sol): return [[f"{S[ta[0]-1]}{S[ta[1]-1]}:{S[tb[0]-1]}{S[tb[1]-1]}" for ta,tb in rnd] for rnd in sol]

print(f"조우초과 {OPT} 를 달성하는 최적해: {len(sols):,}개")
flat=[sum(fmt(s),[]) for s in sols]
dists={tuple(score(f)[2]) for f in flat}
print(f"모든 최적해의 위치별 게임수 분포: {dists}")

random.seed(20270101)
picked=random.sample(range(len(sols)), min(8,len(sols)))
print("\n표에 실을 8개:")
out=[]
for i,ix in enumerate(picked,1):
    rows=fmt(sols[ix]); f=sum(rows,[])
    p,e,pl,cov=score(f)
    print(f"  [{i}] " + "  |  ".join(" ".join(r) for r in rows))
    print(f"      파트너중복 {p} / 조우초과 {e} / 게임수 {pl} / 만난 쌍 {cov}of36")
    assert p==0 and e==OPT and sorted(pl,reverse=True)==[4]*5+[3]*4
    out.append(rows)
json.dump(out, open("n9_patterns.json","w"), ensure_ascii=False, indent=1)
print("\n전부 검증 통과 (파트너중복 0, 조우초과 14, 게임수 4x5+3x4)")
