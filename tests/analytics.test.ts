import { describe, expect, it } from "vitest";
import { analyticsPage } from "@/lib/analytics";

describe("나날 방문 통계", () => {
  it("주소의 쿼리와 해시를 버리고 고정된 화면 이름만 보낸다", () => {
    expect(analyticsPage(new URL("https://nanal.me/settings?google=connected&code=private#token"))).toEqual({
      page_location: "https://nanal.me/settings",
      page_title: "설정 · 나날",
    });
  });

  it.each(["/s/invite", "/shared/private", "/auth/callback", "/reset-password", "/unknown"])("%s 경로는 제외한다", path => {
    expect(analyticsPage(new URL(path, "https://nanal.me"))).toBeNull();
  });

  it.each(["http://localhost:3000", "https://preview.vercel.app", "https://nanal.me.example.org"])("%s 환경은 제외한다", origin => {
    expect(analyticsPage(new URL(origin))).toBeNull();
  });
});
