// 소개 페이지 "함께 쓰는 일정" 견본. 실제 공유 일정 화면(shared-events/shared-event-screen)의 모양과 문구를 따라
// 예시 데이터로 그린다 (실제 계정 캡처는 개인 일정이 드러나서). 움직이지 않는 그림이라 aria-hidden 대신 요약 라벨을 단다.
import { Pencil, Sparkles, Users } from "lucide-react";

const ROWS = [
  { time: "09:30 – 11:30", title: "성산일출봉", note: "입장 마감 전 도착" },
  { time: "12:00 – 13:00", title: "점심 · 해녀의 집", busy: "민수가 수정 중이에요", busyShort: "민수 수정 중" },
  { time: "15:00 – 17:00", title: "섭지코지 산책" },
];

const MEMBERS = [
  { name: "나", role: "주인" },
  { name: "민수", role: "편집" },
  { name: "은정", role: "보기만" },
];

export function SharedTripSample() {
  return (
    <div
      data-slot="product-preview"
      role="img"
      aria-label="공유 일정 견본: 제주 여행에 세 명이 함께 있고, 민수가 점심 일정을 고치는 동안 그 항목은 잠겨 있어요"
      className="rounded-[12px] border border-[var(--ink-rule)] bg-[var(--ink-paper)] p-4 md:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[17px] font-semibold text-[var(--ink-ink)]">
            <Users className="size-4 shrink-0" aria-hidden /> 제주 여행
          </p>
          <p className="mt-0.5 text-[13px] tabular text-[var(--ink-muted)]">12월 20일 – 22일 · 종일</p>
        </div>
        <span className="shrink-0 rounded-[8px] border border-[var(--ink-rule)] px-2.5 py-1 text-[12px] text-[var(--ink-ink)]">공유</span>
      </div>

      <p className="mt-3 flex items-center gap-1.5 text-[12px] text-[var(--ink-muted)]">
        <span className="size-1.5 rounded-full bg-habit" aria-hidden /> 지금 같이 보는 사람: 민수, 은정
      </p>

      <div className="mt-3 flex items-center gap-2 rounded-[10px] border border-dashed border-[var(--ink-rule)] px-3 py-2 text-[13px]">
        <Sparkles className="size-3.5 shrink-0 text-[var(--ink-muted)]" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-[var(--ink-ink-2)]">둘째 날 동쪽 코스로 짜 줘</span>
        <span className="shrink-0 rounded-md bg-[var(--ink-ink)] px-2 py-0.5 text-[12px] font-semibold text-[var(--ink-paper)]">부탁하기</span>
      </div>

      <p className="mt-4 text-[12px] font-semibold text-[var(--ink-muted)]">
        둘째 날 · 12월 21일 <span className="ml-0.5 font-normal tabular">{ROWS.length}</span>
      </p>
      <ul className="mt-1">
        {ROWS.map((r) => (
          <li key={r.title} className="flex min-h-11 items-center gap-3 border-b border-[var(--ink-rule-2)] last:border-b-0">
            <span className="w-[5.75rem] shrink-0 text-[12px] tabular text-[var(--ink-muted)]">{r.time}</span>
            <span className="flex min-w-0 flex-1 flex-col py-2">
              <span className={`truncate text-[14px] ${r.busy ? "text-[var(--ink-muted)]" : "text-[var(--ink-ink)]"}`}>{r.title}</span>
              {r.note && <span className="truncate text-[12px] text-[var(--ink-muted)]">{r.note}</span>}
            </span>
            {r.busy && (
              <span className="flex shrink-0 items-center gap-1 rounded-md bg-[var(--ink-paper-3)] px-1.5 py-0.5 text-[11px] text-[var(--ink-muted)]">
                <Pencil className="size-3" aria-hidden />
                <span className="hidden sm:inline">{r.busy}</span>
                <span className="sm:hidden">{r.busyShort}</span>
              </span>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[var(--ink-rule-2)] pt-3">
        {MEMBERS.map((m) => (
          <span key={m.name} className="inline-flex items-center gap-1 rounded-full bg-[var(--ink-paper-3)] px-2.5 py-1 text-[12px] text-[var(--ink-ink)]">
            {m.name} <span className="text-[var(--ink-muted)]">· {m.role}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
