from itertools import combinations
import sys
def run(N, REST, ROUNDS=4, extra=14):
    IDX={p:i for i,p in enumerate(combinations(range(1,N+1),2))}
    def bit(a,b): return 1<<IDX[(min(a,b),max(a,b))]
    def ropts(ps):
        ps=sorted(ps); out=[]; first=ps[0]
        for trio in combinations([p for p in ps if p!=first],3):
            g1=(first,)+trio; g2=tuple(p for p in ps if p not in g1)
            def teams(g):
                a=g[0]
                return [((a,b),tuple(x for x in g if x not in (a,b))) for b in g[1:]]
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
    G=sum(len(o[0][2]) for o in OPTS); LB=max(0,6*G-N*(N-1)//2)
    print(f"N={N}, {G}게임, 가능쌍 {N*(N-1)//2}, 하한 {LB}", flush=True)
    for target in range(LB, LB+extra):
        found=[None]; nodes=[0]
        def dfs(r,pu,eu,cost,acc):
            if found[0]: return
            if r==ROUNDS: found[0]=list(acc); return
            for pm,em,d in OPTS[r]:
                if pu&pm: continue
                c=bin(eu&em).count("1")
                if cost+c>target: continue
                nodes[0]+=1
                if nodes[0] % 5000000 == 0: print(f"    ... {nodes[0]:,} 노드", flush=True)
                acc.append(d)
                dfs(r+1,pu|pm,eu|em,cost+c,acc)
                if found[0]: return
                acc.pop()
        dfs(0,0,0,0,[])
        print(f"  조우초과 {target:>2} : {'★ 달성' if found[0] else '불가능 (완전탐색 반증)'}   노드 {nodes[0]:,}", flush=True)
        if found[0]:
            S="123456789A"
            for i,rnd in enumerate(found[0],1):
                g="   ".join(f"{S[ta[0]-1]}{S[ta[1]-1]}:{S[tb[0]-1]}{S[tb[1]-1]}" for ta,tb in rnd)
                print(f"    R{i}  {g}      휴식 {','.join(S[p-1] for p in sorted(REST[i-1]))}")
            return target
run(9, [{9},{8},{7},{6}])
