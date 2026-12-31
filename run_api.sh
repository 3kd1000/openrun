#!/bin/bash
export SPRING_DATASOURCE_URL="jdbc:postgresql://localhost:5432/openrun"
export SPRING_DATASOURCE_USERNAME="openrun"
# 비밀번호는 저장소에 두지 않는다. 이 저장소는 public 이다.
export SPRING_DATASOURCE_PASSWORD="$(cat "${DB_PASSWORD_FILE:-$HOME/openrun/.db-password}")"
export SPRING_PROFILES_ACTIVE="local"

./gradlew :api:bootRun
