package com.example.openrunapi.domain.draw.model;

public enum DrawType {
    AA,
    AB,
    SEED,
    MANUAL,
    /**
     * 선착순(도착 순서) 대진.
     *
     * 다른 방식은 참가자를 무작위로 섞어 번호에 꽂지만, 이 방식은 당일 코트에
     * 도착한 순서가 곧 번호다. 일찍 온 사람이 더 많은 게임을 한다.
     */
    ARRIVAL
} 