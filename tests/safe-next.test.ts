import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/safe-next";

const ORIGIN = "https://agenda.example";

describe("safeNextPath", () => {
  it("같은 사이트 경로는 그대로 쓴다", () => {
    expect(safeNextPath("/s/abc")).toBe("/s/abc");
    expect(safeNextPath("/settings?google=1")).toBe("/settings?google=1");
  });

  it("없거나 루트면 오늘 화면", () => {
    expect(safeNextPath(null)).toBe("/today");
    expect(safeNextPath("/")).toBe("/today");
  });

  it("다른 사이트로는 보내지 않는다", () => {
    expect(safeNextPath("//evil.example/x")).toBe("/today");
    expect(safeNextPath("/\\evil.example")).toBe("/today");
    expect(safeNextPath("https://evil.example/s/abc", ORIGIN)).toBe("/today");
    expect(safeNextPath("javascript:alert(1)", ORIGIN)).toBe("/today");
  });

  it("인증 메일이 실어 온 전체 주소는 origin 이 같을 때만 경로를 꺼낸다", () => {
    expect(safeNextPath(`${ORIGIN}/s/abc`, ORIGIN)).toBe("/s/abc");
    expect(safeNextPath(`${ORIGIN}/`, ORIGIN)).toBe("/today");
    expect(safeNextPath(`${ORIGIN}/s/abc`)).toBe("/today");
  });
});
