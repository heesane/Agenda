// Google Calendar 단방향 읽기. 앱은 이 인터페이스만 알고, 실제 API 호출은 환경 변수가 있을 때만 켠다.

export interface ExternalEvent {
  /** Google 이벤트 id (items.external_id) */
  id: string;
  title: string;
  /** ISO. 종일이면 그날 00:00 (Asia/Seoul) */
  startsAt: string;
  endsAt: string | null;
  allDay: boolean;
  notes: string | null;
}

export interface CalendarSource {
  readonly kind: "google" | "fake";
  readonly label: string;
  listEvents(from: Date, to: Date): Promise<ExternalEvent[]>;
}

export interface ImportResult {
  added: number;
  updated: number;
  removed: number;
}
