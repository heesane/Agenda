"use client";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { isSupabaseConfigured } from "../env";
import { getBrowserSupabase } from "../supabase/client";
import { LocalRepository } from "./local-repo";
import type { Repository } from "./repository";
import { SupabaseRepository } from "./supabase-repo";

const RepoContext = createContext<Repository | null>(null);

function createRepository(): Repository {
  return isSupabaseConfigured ? new SupabaseRepository(getBrowserSupabase()) : new LocalRepository();
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, refetchOnWindowFocus: true, retry: 1 },
          mutations: { retry: 0 },
        },
      }),
  );
  const [repo] = useState(createRepository);
  return (
    <QueryClientProvider client={queryClient}>
      <RepoContext value={repo}>
        <RealtimeBridge repo={repo} />
        {children}
      </RepoContext>
    </QueryClientProvider>
  );
}

/** 다른 기기·탭의 변경을 받아 캐시를 새로 고친다 */
function RealtimeBridge({ repo }: { repo: Repository }) {
  const queryClient = useQueryClient();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = repo.subscribe(() => {
      // 한꺼번에 여러 행이 바뀌어도 한 번만 다시 읽는다
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void queryClient.invalidateQueries({ queryKey: ["snapshot"] }), 150);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [repo, queryClient]);
  return null;
}

export function useRepo(): Repository {
  const repo = useContext(RepoContext);
  if (!repo) throw new Error("useRepo 는 DataProvider 안에서만 쓸 수 있어요");
  return repo;
}
