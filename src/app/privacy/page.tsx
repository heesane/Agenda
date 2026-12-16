import type { Metadata } from "next";

import { openGraph } from "@/lib/site";

const DESCRIPTION = "나날이 어떤 정보를 저장하고, 어디로 보내고, 언제 지우는지 적어 둔 문서예요.";

export const metadata: Metadata = {
  title: "개인정보처리방침",
  description: DESCRIPTION,
  alternates: { canonical: "/privacy" },
  openGraph: openGraph("/privacy", "나날 개인정보처리방침", DESCRIPTION),
};

// 로그인 없이 열린다 (proxy 의 PUBLIC_PATHS). Google OAuth 동의 화면의 "개인정보처리방침 URL" 로 쓴다.
// 실제 동작(src/·supabase/functions/)과 다르게 쓰지 않는다. 기능이 바뀌면 여기도 고친다.
export default function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-5 py-12 text-[15px] leading-relaxed">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">나날 개인정보처리방침</h1>
        <p className="text-sm text-muted-foreground">시행일 2026년 12월 16일</p>
      </header>

      <p>
        나날은 할 일·습관·일정을 정리하는 개인용 앱이에요. 이메일과 비밀번호로 가입해서 쓰고, 가입할 때 그 이메일로 확인 메일을 한 번 보내요. 이 문서는 앱이 어떤
        정보를 왜 저장하고 어떻게 다루는지 적어 둔 거예요.
      </p>

      <Section title="저장하는 정보">
        <ul className="list-disc space-y-1 pl-5">
          <li>계정: 로그인 이메일</li>
          <li>직접 넣은 내용: 할 일, 습관과 체크 기록, 일정, 채팅 내용, 알림 설정</li>
          <li>알림: 웹 푸시를 켠 기기의 푸시 구독 정보</li>
          <li>Claude API 키: 직접 넣은 경우에만. 암호화된 저장소(Supabase Vault)에 두고, 화면에는 끝 4자리만 보여요</li>
          <li>Google Calendar를 연결한 경우: 아래 「Google 사용자 데이터」에 적은 정보</li>
        </ul>
        <p>설정에서 「날씨 보여 주기」를 켜면, 브라우저가 대략의 위치(소수 첫째 자리까지, 약 10km 단위)를 날씨 서비스 Open-Meteo 에 보내 지금 날씨만 받아요. 위치는 나날 서버에 보내거나 저장하지 않고, 받은 날씨만 이 기기에 30분 동안 저장해요. 끄면 바로 멈춰요.</p>
      </Section>

      <Section title="Google 사용자 데이터">
        <p>Google Calendar 연결은 선택이에요. 연결하면 앱은 Google 계정에 대해 다음만 다뤄요.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            권한: <code className="text-sm">calendar.events</code> (캘린더 일정 읽기·만들기·고치기). 다른 캘린더 설정이나 공유 설정은 건드리지 않아요.
          </li>
          <li>쓰기: 내가 앱에서 일정을 추가하거나(채팅 제안 카드를 눌러 저장하는 것 포함), Google 일정을 고치거나 옮기거나 지울 때만 그 일정 하나를 Google 캘린더에 반영해요. 새 일정 창의 「Google Calendar에도 추가」를 끄면 나날에만 저장해요. AI나 자동 작업이 혼자 Google 캘린더에 쓰지 않아요.</li>
          <li>읽는 범위: 기본 캘린더의 지난 1주 ~ 앞으로 60일 일정의 제목, 시작·끝 시각, 종일 여부, 장소, 설명</li>
          <li>쓰임: 앱의 캘린더·오늘 화면에 같이 보여 주고, 일정 전에 알림을 보내는 데만 써요. 5분마다 다시 읽어 Google 쪽 변경을 반영해요.</li>
          <li>보관: 읽어 온 일정은 내 계정 데이터로 저장돼요. 갱신 토큰(refresh token)은 암호화된 저장소에만 두고 브라우저로 내려보내지 않아요.</li>
          <li>공유: 다른 사람이나 회사에 팔거나 넘기지 않고, 광고에 쓰지 않으며, AI 모델 학습에 쓰지 않아요.</li>
        </ul>
        <p>
          나날이 Google API에서 받은 정보를 쓰고 다른 앱으로 옮기는 방식은{" "}
          <a className="underline" href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">
            Google API 서비스 사용자 데이터 정책
          </a>
          의 제한적 사용(Limited Use) 요건을 따라요.
        </p>
      </Section>

      <Section title="웹사이트 방문 통계">
        <p>
          어떤 화면을 자주 찾는지 알아보기 위해 Google 태그 관리자로 Google 애널리틱스 4를 실행해요. Google은 쿠키로 방문을 구분하고
          화면 경로와 이름, 유입 사이트, 방문 시각, 기기·브라우저 정보를 처리해요. 광고 개인 최적화에는 쓰지 않아요.
        </p>
        <p>
          일정과 채팅 내용, 로그인 이메일, 공유 코드와 주소의 검색 매개변수는 방문 통계에 보내지 않아요.
          브라우저에서 추적 금지(Do Not Track)를 켜면 분석 태그를 불러오지 않아요.
        </p>
      </Section>

      <Section title="정보를 보내는 곳">
        <ul className="list-disc space-y-1 pl-5">
          <li>Supabase: 로그인, 데이터 저장, 서버 함수 실행</li>
          <li>Vercel: 웹 화면 제공</li>
          <li>Anthropic: 채팅 AI를 쓸 때, 직접 넣은 Claude 키로 그 대화와 필요한 일정 정보를 보내요</li>
          <li>Google: 웹사이트 방문 통계와 Calendar 연결 시 일정 조회·추가·수정·삭제</li>
          <li>푸시 서비스(Apple·Google 등): 알림 내용 전달</li>
        </ul>
      </Section>

      <Section title="지우기">
        <ul className="list-disc space-y-1 pl-5">
          <li>설정 → 외부 캘린더 연동 → Google Calendar → 연동 해제를 누르면 저장된 Google 토큰을 바로 지워요. Google 계정 설정에서 앱 권한을 직접 회수할 수도 있어요.</li>
          <li>설정에서 Claude 키를 지울 수 있고, 항목과 대화는 화면에서 지울 수 있어요.</li>
          <li>
            설정 → 계정 → 회원 탈퇴에서 계정과 모든 데이터를 바로 지울 수 있어요. 할 일, 습관과 체크 기록, 일정, 채팅, 알림 설정, 푸시 구독, Claude 키, Google 토큰이 함께 지워지고 Google 쪽 앱 권한도 회수해요. 되돌릴 수 없어요.
          </li>
          <li>내가 만든 공유 일정은 탈퇴하면 함께 지워져서 멤버도 더는 볼 수 없어요. 다른 사람이 만든 공유 일정에 내가 넣은 세부 일정은 그 일정을 만든 사람의 데이터로 남아요.</li>
          <li>앱에서 탈퇴할 수 없는 상황이면 관리자에게 요청해 주세요. 지체 없이 지워요.</li>
        </ul>
      </Section>

      <Section title="문의">
        <p>
          관리자에게 직접 연락하거나{" "}
          <a className="underline" href="https://github.com/heesane/Nanal/issues" target="_blank" rel="noreferrer">
            GitHub 이슈
          </a>
          로 남겨 주세요.
        </p>
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}
