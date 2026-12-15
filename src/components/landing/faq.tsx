// 소개 페이지 자주 묻는 질문. <details> 로 접고 펴서 스크립트 없이 키보드·스크린 리더에서 그대로 동작한다.
// 답은 코드와 개인정보처리방침에 있는 사실만 쓴다 (2026-12-02 기준):
//  - 가입: 누구나 이메일·비밀번호로, 확인 메일의 링크를 눌러야 끝난다 (2026-12-09, /signup)
//  - AI: 지금은 설정에 넣은 Claude 키로 부른다 (나중엔 결제 시 키 없이 서비스 모델 사용 예정). 키가 없어도 분명한 문장은 빠른 추가 파서가 바로 처리 (quick-add-dialog aiReady)
//  - Google 질문은 펼쳐 둔 google-data-note 로 옮겼다 (OAuth 심사가 접힌 내용을 놓칠 수 있어서)
//  - 탈퇴: 설정에서 직접. 공유 일정 주인이면 같이 지워진다고 경고
//  - 알림: 웹 푸시. iPhone 은 홈 화면에 추가한 앱에서 (push/subscribe). 방해 금지 시간은 AI 준비 알림에 적용 (planner)
import Link from "next/link";
import { ChevronDown } from "lucide-react";

// 소개 페이지 JSON-LD(FAQPage)에도 그대로 실려서 답은 글자로만 쓴다
export const FAQ: { q: string; a: string }[] = [
  {
    q: "누구나 가입할 수 있나요?",
    a: "네, 이메일과 비밀번호로 가입할 수 있어요. 가입하면 확인 메일이 가고, 메일의 링크를 누르면 바로 쓸 수 있어요. 공유 일정 링크를 받았다면 그 링크에서 가입하거나 로그인하면 일정으로 바로 들어가요.",
  },
  {
    // 베타라 지금은 무료. AI 쪽은 나중에 유료가 될 수 있다는 정도로만 열어 둔다 (2026-12-02 Ted)
    q: "돈이 드나요?",
    a: "지금은 베타라 무료로 쓸 수 있어요. 나중에 AI 기능은 유료가 될 수 있는데, 바뀌게 되면 미리 알려 드릴게요. 지금 AI 기능은 설정에 직접 넣은 Claude API 키로 부르고, 그 사용료는 키를 만든 Anthropic 계정에 청구돼요.",
  },
  {
    q: "알림은 어떻게 받나요?",
    a: "알림을 켠 브라우저와 데스크톱 앱에 웹 푸시로 와요. iPhone은 Safari에서 '홈 화면에 추가'한 뒤 그 앱에서 알림을 켜면 받아요. AI가 잡아 주는 준비 알림은 설정한 방해 금지 시간을 피해요.",
  },
  {
    // 탈퇴: 설정 → 계정 → 회원 탈퇴 (supabase/functions/delete-account, db/09)
    q: "탈퇴하면 내 데이터는 어떻게 되나요?",
    a: "설정에서 바로 탈퇴할 수 있고, 그때 계정과 할 일·습관·일정·채팅, Claude 키, Google 연결까지 모두 지워져요. 내가 만든 공유 일정도 함께 지워져서, 탈퇴 전에 한 번 더 알려 드려요.",
  },
  {
    // 나중에 결제하면 키 없이 서비스 쪽 모델(Claude·ChatGPT 등)을 쓰게 될 수 있어서, 제공사는 "지금은"으로만 쓴다 (2026-12-02 Ted)
    q: "AI는 내 일정을 어디까지 보나요?",
    a: "채팅을 하거나 애매한 문장을 빠른 추가에 넣을 때만, 그 문장과 답하는 데 필요한 일정 정보를 AI 모델에 보내요. 지금은 내가 넣은 Claude 키로 Anthropic에 보내요. 나중에 키 없이 쓰는 방식이 생기면 어느 회사 모델로 보내는지 함께 알려 드릴게요. AI는 카드로 제안만 하고, 저장은 내가 눌러야 돼요.",
  },
];

export function Faq() {
  return (
    <div>
      <ul className="border-t border-[var(--ink-rule)]">
        {FAQ.map(({ q, a }) => (
          <li key={q} className="border-b border-[var(--ink-rule)]">
            <details className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-[17px] font-semibold text-[var(--ink-ink)] marker:content-none focus-visible:ring-2 focus-visible:ring-[var(--ink-focus)] focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                {q}
                <ChevronDown aria-hidden className="size-4 shrink-0 text-[var(--ink-muted)] transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <p className="max-w-[40rem] pb-5 text-[16px] leading-[1.65]">{a}</p>
            </details>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-[14px] text-[var(--ink-muted)]">
        더 자세한 내용은{" "}
        <Link href="/privacy" className="font-semibold text-[var(--ink-ink)] underline underline-offset-4">
          개인정보처리방침
        </Link>
        에 있어요.
      </p>
    </div>
  );
}
