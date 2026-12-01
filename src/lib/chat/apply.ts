// 제안 카드를 눌렀을 때 실제로 저장한다. AI 가 준 입력은 여기서 한 번 더 검증한다.
import { validateToolCall } from "@shared/chat-core.ts";
import type { CompleteItemInput, CreateItemInput, UpdateItemInput } from "@shared/schemas.ts";
import { toDateKey } from "@shared/time.ts";
import type { StoredToolCall } from "@shared/types.ts";
import type { Repository, Snapshot } from "../data/repository";
import { RepoError } from "../data/repository";

export async function applyToolCall(repo: Repository, call: Pick<StoredToolCall, "name" | "input">, snapshot: Snapshot): Promise<void> {
  const v = validateToolCall(call.name, call.input);
  if (!v.ok) throw new RepoError(`제안 내용이 올바르지 않아요 (${v.error})`, "invalid_proposal");
  switch (v.name) {
    case "create_item":
      await repo.createItem(v.input as CreateItemInput, "chat");
      return;
    case "update_item":
      await repo.updateItem(v.input as UpdateItemInput);
      return;
    case "complete_item": {
      const input = v.input as CompleteItemInput;
      const item = snapshot.items.find((i) => i.id === input.id);
      if (!item) throw new RepoError("체크할 항목을 찾지 못했어요", "not_found");
      if (item.kind === "habit") await repo.setCheckin(item.id, input.date ?? toDateKey(new Date()), true);
      else await repo.setTaskDone(item.id, true);
      return;
    }
    default:
      throw new RepoError("이 제안은 직접 적용할 수 없어요", "unsupported");
  }
}
