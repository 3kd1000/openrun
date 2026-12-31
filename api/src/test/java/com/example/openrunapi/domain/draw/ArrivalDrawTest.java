package com.example.openrunapi.domain.draw;

import com.example.openrunapi.domain.draw.model.DrawPattern;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 선착순 대진표(ARRIVAL_PATTERNS)가 설계 조건을 지키는지 고정한다.
 *
 * 표 자체는 오프라인 전수 탐색으로 만들었지만(tools/draw-solver), 누가 손으로
 * 고치면 조용히 품질이 떨어진다. 여기서 수치로 잡는다.
 */
class ArrivalDrawTest {

    /** "13:25" 를 팀 두 개로 쪼갠다. */
    private static List<List<Integer>> teams(String game) {
        String[] parts = game.split(":");
        List<List<Integer>> out = new ArrayList<>();
        for (String p : parts) {
            List<Integer> t = new ArrayList<>();
            for (char c : p.toCharArray()) t.add(Character.getNumericValue(c));
            out.add(t);
        }
        return out;
    }

    private static Map<Integer, Integer> playCounts(List<String> pattern) {
        Map<Integer, Integer> c = new HashMap<>();
        for (String g : pattern)
            for (List<Integer> t : teams(g))
                for (int p : t) c.merge(p, 1, Integer::sum);
        return c;
    }

    @Test
    @DisplayName("9인 표: 도착 1~5번이 4게임, 6~9번이 3게임")
    void gameCountsFollowArrivalOrder() {
        for (List<String> pattern : DrawPattern.ARRIVAL_PATTERNS.get(9)) {
            Map<Integer, Integer> counts = playCounts(pattern);
            assertThat(counts.keySet()).containsExactlyInAnyOrderElementsOf(
                    List.of(1, 2, 3, 4, 5, 6, 7, 8, 9));
            for (int pos = 1; pos <= 5; pos++)
                assertThat(counts.get(pos)).as("도착 %d번", pos).isEqualTo(4);
            for (int pos = 6; pos <= 9; pos++)
                assertThat(counts.get(pos)).as("도착 %d번", pos).isEqualTo(3);
        }
    }

    @Test
    @DisplayName("9인 표: 라운드마다 정해진 번호가 쉰다 (늦게 온 순서대로 앞 라운드)")
    void restFollowsArrivalOrder() {
        List<List<Integer>> rests = DrawPattern.ARRIVAL_RESTS.get(9);
        for (List<String> pattern : DrawPattern.ARRIVAL_PATTERNS.get(9)) {
            for (int round = 0; round < 4; round++) {
                Set<Integer> playing = new HashSet<>();
                for (int g = round * 2; g < round * 2 + 2; g++)
                    for (List<Integer> t : teams(pattern.get(g))) playing.addAll(t);
                for (int resting : rests.get(round))
                    assertThat(playing).as("R%d 휴식 %d", round + 1, resting).doesNotContain(resting);
                assertThat(playing).hasSize(8);
            }
        }
    }

    @Test
    @DisplayName("9인 표: 파트너 중복 0 (이론적 최적)")
    void noRepeatedPartners() {
        for (List<String> pattern : DrawPattern.ARRIVAL_PATTERNS.get(9)) {
            Set<Set<Integer>> seen = new HashSet<>();
            for (String g : pattern)
                for (List<Integer> t : teams(g))
                    assertThat(seen.add(new HashSet<>(t))).as("파트너 중복 %s", t).isTrue();
            assertThat(seen).hasSize(16);
        }
    }

    @Test
    @DisplayName("9인 표: 조우 초과 14 (전수 탐색으로 증명된 최적값)")
    void encounterExcessIsOptimal() {
        for (List<String> pattern : DrawPattern.ARRIVAL_PATTERNS.get(9)) {
            Map<Set<Integer>, Integer> enc = new HashMap<>();
            for (String g : pattern) {
                List<Integer> four = new ArrayList<>();
                for (List<Integer> t : teams(g)) four.addAll(t);
                for (int i = 0; i < four.size(); i++)
                    for (int j = i + 1; j < four.size(); j++)
                        enc.merge(new HashSet<>(List.of(four.get(i), four.get(j))), 1, Integer::sum);
            }
            int excess = enc.values().stream().mapToInt(c -> c - 1).sum();
            assertThat(excess).as("조우 초과").isEqualTo(14);
            assertThat(enc.keySet()).as("36쌍 중 만난 쌍").hasSize(34);
        }
    }

    @Test
    @DisplayName("9인 표: 매주 같은 대진이 나오지 않도록 변형이 여러 개")
    void hasMultipleVariants() {
        List<List<String>> variants = DrawPattern.ARRIVAL_PATTERNS.get(9);
        assertThat(variants).hasSizeGreaterThanOrEqualTo(8);
        assertThat(new HashSet<>(variants)).as("중복된 변형").hasSameSizeAs(variants);
    }

    @Test
    @DisplayName("기존 AA 표는 건드리지 않았다 (파트너 중복 0 유지)")
    void existingAaPatternsUntouched() {
        for (Map.Entry<Integer, List<String>> e : DrawPattern.AA_PATTERNS.entrySet()) {
            Set<Set<String>> seen = new HashSet<>();
            for (String g : e.getValue())
                for (String team : g.split(":")) {
                    Set<String> pair = new HashSet<>();
                    for (char c : team.toCharArray()) pair.add(String.valueOf(c));
                    assertThat(seen.add(pair)).as("N=%d 파트너 중복 %s", e.getKey(), pair).isTrue();
                }
        }
    }
}
