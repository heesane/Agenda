import { describe, expect, it } from "vitest";
import { weatherFromCode } from "@/lib/weather/weather";

describe("weatherFromCode", () => {
  it("맑음: 0·1", () => {
    expect(weatherFromCode(0)).toBe("clear");
    expect(weatherFromCode(1)).toBe("clear");
  });
  it("흐림: 구름·안개", () => {
    for (const c of [2, 3, 45, 48]) expect(weatherFromCode(c)).toBe("cloudy");
  });
  it("비: 이슬비·비·소나기·뇌우", () => {
    for (const c of [51, 55, 57, 61, 65, 67, 80, 82, 95, 99]) expect(weatherFromCode(c)).toBe("rain");
  });
  it("눈: 눈·싸락눈·눈 소나기", () => {
    for (const c of [71, 75, 77, 85, 86]) expect(weatherFromCode(c)).toBe("snow");
  });
});
