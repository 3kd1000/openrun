package com.example.openrunapi.domain.externalrequest.model;

/**
 * 외부 요청 종류.
 *
 * 과거에는 GUEST(게스트 모집), INTERCLUB(교류전 모집)도 있었으나 운영 데이터상
 * 48건이 전부 JOIN이었고 게스트/교류전 요청은 한 건도 없어 기능째로 제거했다.
 */
public enum ExternalRequestType {
    JOIN
}
