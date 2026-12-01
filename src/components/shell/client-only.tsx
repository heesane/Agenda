"use client";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useMounted } from "@/hooks/use-mounted";

/** 화면 내용은 브라우저에 붙은 뒤에 그린다. 서버 프리렌더에는 뼈대만 들어간다 (use-mounted.ts 참고) */
export function ClientOnly({ children }: { children: ReactNode }) {
  return useMounted() ? children : <ContentSkeleton />;
}

export function ContentSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-5 pt-10 md:px-8" aria-busy aria-label="불러오는 중">
      <Skeleton className="h-8 w-32" />
      <Skeleton className="h-4 w-48" />
      <Skeleton className="mt-4 h-14 w-full rounded-xl" />
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-8 w-3/4" />
    </div>
  );
}
