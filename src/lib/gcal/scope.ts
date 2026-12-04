// Google Calendar 권한 범위. 서버(/auth/google)와 브라우저가 같이 쓴다.
// calendar.events: 일정 읽기 + 앱에서 고치기·지우기 (google-data-note, privacy 와 맞춘다).
// 예전에 calendar.readonly 로 연결한 사람은 읽기만 되고, 고치려 하면 gcal-sync 가 write_scope_missing 을 돌려준다.
export const GOOGLE_SCOPE = "https://www.googleapis.com/auth/calendar.events";
