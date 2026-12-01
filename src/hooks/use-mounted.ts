"use client";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * 브라우저에 붙은 뒤에만 true.
 * 이 앱의 데이터·현재 시각은 전부 브라우저에서 정해지므로, 서버 프리렌더에는 내비게이션 셸만 넣고
 * 화면 내용은 마운트 뒤에 그린다 (Next 16 cacheComponents 의 정적 셸 규칙과 맞춘다).
 */
export function useMounted(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
