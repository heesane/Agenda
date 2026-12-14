"use client";
// 새 비밀번호 칸 (가입·재설정). 확인 칸을 두 번 받는 대신 "보기"로 직접 확인한다.
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MIN_PASSWORD } from "@/lib/password";

export function NewPasswordField({ label, value, onChange, invalid }: { label: string; value: string; onChange: (v: string) => void; invalid: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <Label htmlFor="password">{label}</Label>
        <button
          type="button"
          aria-controls="password"
          onClick={() => setShow((v) => !v)}
          className="-my-2 -mr-2 inline-flex min-h-11 cursor-pointer items-center rounded-md px-2 text-[13px] text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {show ? "숨기기" : "보기"}
        </button>
      </div>
      <Input
        id="password"
        type={show ? "text" : "password"}
        autoComplete="new-password"
        required
        minLength={MIN_PASSWORD}
        aria-describedby="password-hint"
        aria-invalid={invalid || undefined}
        className="h-11"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <p id="password-hint" className="text-[13px] text-muted-foreground">
        {MIN_PASSWORD}자 이상
      </p>
    </div>
  );
}
