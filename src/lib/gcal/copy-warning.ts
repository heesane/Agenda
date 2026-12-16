"use client";
// 나날에는 저장했는데 Google Calendar 에 못 넣었을 때 알린다. 권한이 모자라거나 연결이 끊겼으면 다시 연결 버튼을 붙인다
import { toast } from "sonner";
import { GoogleCopyError } from "../data/repository";
import { connectGoogle } from "./connect";

const RECONNECT_CODES = new Set(["write_scope_missing", "revoked", "not_connected"]);

/** GoogleCopyError 면 경고를 띄우고 true. 다른 오류면 false (부르는 쪽이 그대로 던진다) */
export function warnGoogleCopy(err: unknown): err is GoogleCopyError {
  if (!(err instanceof GoogleCopyError)) return false;
  toast.warning(err.message, {
    duration: 8000,
    action: RECONNECT_CODES.has(err.code)
      ? {
          label: "Google 다시 연결",
          onClick: () => {
            void connectGoogle()
              .then((r) => r === "browser" && toast("브라우저에서 Google 연결을 마치면 앱으로 돌아와요"))
              .catch((e: unknown) => toast.error(e instanceof Error ? e.message : "Google 연결을 시작하지 못했어요"));
          },
        }
      : undefined,
  });
  return true;
}
