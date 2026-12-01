// Claude 호출 (Deno 전용). 공식 SDK 를 쓰고, 키는 요청한 사용자의 것(BYOK)을 Vault 에서 꺼내 넘긴다.
import Anthropic from "@anthropic-ai/sdk";

export function claudeClient(apiKey: string): Anthropic {
  return new Anthropic({ apiKey, maxRetries: 1, timeout: 60_000 });
}

export function isAuthError(err: unknown): boolean {
  return err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError;
}

export function isRateLimit(err: unknown): boolean {
  return err instanceof Anthropic.RateLimitError;
}

/** 모델별 요청 옵션. Sonnet 5.5 는 서버 측 거절 대체(fallbacks)를 켜고, 채팅은 effort 를 낮게 둔다 */
export function modelOptions(model: string, purpose: "chat" | "planner") {
  const effort = purpose === "chat" ? "low" : "low";
  const base = { output_config: { effort } } as Record<string, unknown>;
  if (model.startsWith("claude-sonnet-5-5") || model.startsWith("claude-opus-5-5")) {
    return { ...base, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };
  }
  return base;
}

/** 응답에서 텍스트만 이어 붙인다 */
export function textOf(content: Anthropic.Beta.BetaContentBlock[]): string {
  return content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
}
