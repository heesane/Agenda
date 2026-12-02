"use client";
// /s/[code]: 공유 링크로 들어오면 멤버로 추가하고(join_trip RPC) 그 공유 일정 화면으로 보낸다.
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/common/page-header";
import { useRepo } from "@/lib/data/provider";

export function JoinScreen() {
  const { code } = useParams<{ code: string }>();
  const repo = useRepo();
  const router = useRouter();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    repo
      .joinTrip(code)
      .then(async (id) => {
        if (!id) return setError("열 수 없는 링크예요. 링크가 바뀌었을 수 있으니 보낸 사람에게 새 링크를 부탁해 주세요.");
        await qc.invalidateQueries({ queryKey: ["snapshot"] });
        router.replace(`/shared/${id}`);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "참가하지 못했어요"));
  }, [code, repo, router, qc]);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
      <PageHeader title="공유 일정" subtitle={error ? undefined : "참가하는 중이에요"} />
      {error && (
        <div className="flex flex-col gap-4 px-5 md:px-8">
          <p role="alert" className="text-sm text-muted-foreground">
            {error}
          </p>
          <Link href="/calendar" className="self-start text-sm font-medium underline underline-offset-4">
            캘린더로 가기
          </Link>
        </div>
      )}
    </div>
  );
}
