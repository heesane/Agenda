// Google Calendar 단방향 읽기. 형식과 비교 규칙은 Edge Function 과 같이 쓰는 @shared/gcal.ts 에 있다.
export type { ExternalEvent, ImportResult } from "@shared/gcal.ts";
import type { ExternalEvent } from "@shared/gcal.ts";

/** 데모 모드에서 브라우저가 직접 읽는 소스 (가짜 데이터). 실제 Google 은 서버(gcal-sync)가 읽는다 */
export interface CalendarSource {
  readonly kind: "google" | "fake";
  readonly label: string;
  listEvents(from: Date, to: Date): Promise<ExternalEvent[]>;
}
