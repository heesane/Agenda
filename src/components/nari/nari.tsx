"use client";
// 나리: 나날의 캐릭터. 지평선 위의 해이고, 시간대에 따라 높이와 색이 바뀌고 밤에는 반달이 된다.
// 일하는 화면(목록·캘린더)에는 넣지 않는다. 빈 상태·하루 완료·채팅·브랜드 표시에만 쓴다 (DESIGN.md "캐릭터").
// 움직임은 상태가 바뀔 때 한 번만 재생한다. 계속 도는 건 "생각 중"(일이 진행 중인 동안)과 밤의 z 세 번뿐이다.
import { useEffect, useId, useState } from "react";
import { cn } from "@/lib/utils";

export type NariPhase = "dawn" | "day" | "dusk" | "night";
export type NariMood = "idle" | "thinking" | "done" | "surprised" | "empty" | "sleep";

/** 시각(0~23)으로 시간대를 고른다. 5~9 아침, 10~16 낮, 17~20 저녁, 그 밖은 밤 */
export function phaseOf(hour: number): NariPhase {
  if (hour >= 5 && hour < 10) return "dawn";
  if (hour >= 10 && hour < 17) return "day";
  if (hour >= 17 && hour < 21) return "dusk";
  return "night";
}

/** 서버 렌더와 첫 화면이 같도록 처음엔 낮으로 그리고, 마운트한 뒤 지금 시각으로 바꾼다. 10분마다 다시 본다 */
export function useNariPhase(): NariPhase {
  const [phase, setPhase] = useState<NariPhase>("day");
  useEffect(() => {
    const update = () => setPhase(phaseOf(new Date().getHours()));
    update();
    const id = setInterval(update, 10 * 60_000);
    return () => clearInterval(id);
  }, []);
  return phase;
}

const HORIZON = 92;

// 시간대별 몸: 원의 중심·반지름, 얼굴 기준점, 색
const BODY: Record<NariPhase, { cx: number; cy: number; r: number; fx: number; fy: number; fill: string }> = {
  dawn: { cx: 60, cy: 92, r: 34, fx: 60, fy: 76, fill: "var(--nari-sun)" },
  day: { cx: 60, cy: 60, r: 30, fx: 60, fy: 60, fill: "var(--nari-sun)" },
  dusk: { cx: 60, cy: 102, r: 34, fx: 60, fy: 82, fill: "var(--nari-dusk)" },
  night: { cx: 60, cy: 92, r: 34, fx: 60, fy: 76, fill: "var(--nari-moon)" },
};

const INK = "var(--nari-ink)";
const stroke = { stroke: INK, strokeWidth: 3, strokeLinecap: "round" as const, fill: "none" };

function Face({ mood, x, y }: { mood: NariMood; x: number; y: number }) {
  const lx = x - 11;
  const rx = x + 11;
  const ey = y - 3;
  switch (mood) {
    case "thinking":
      return (
        <g>
          <circle cx={lx + 2} cy={ey - 2} r={3.4} fill={INK} />
          <circle cx={rx + 2} cy={ey - 2} r={3.4} fill={INK} />
          <path d={`M${x - 2} ${y + 8} h5`} {...stroke} />
        </g>
      );
    case "done":
      return (
        <g>
          <path d={`M${lx - 5} ${ey + 2} q5 -7 10 0 M${rx - 5} ${ey + 2} q5 -7 10 0`} {...stroke} />
          <path d={`M${x - 7.5} ${y + 6} q7.5 8 15 0`} {...stroke} />
        </g>
      );
    case "surprised":
      return (
        <g>
          <circle cx={lx} cy={ey} r={5} fill={INK} />
          <circle cx={rx} cy={ey} r={5} fill={INK} />
          <circle cx={lx + 1.6} cy={ey - 1.6} r={1.6} fill="white" />
          <circle cx={rx + 1.6} cy={ey - 1.6} r={1.6} fill="white" />
          <ellipse cx={x} cy={y + 9} rx={3.2} ry={3.8} fill="none" stroke={INK} strokeWidth={2.6} />
        </g>
      );
    case "empty":
      return (
        <g>
          <circle cx={lx - 3} cy={ey + 1} r={3} fill={INK} />
          <circle cx={rx - 3} cy={ey + 1} r={3} fill={INK} />
        </g>
      );
    case "sleep":
      return (
        <g>
          <path d={`M${lx - 5} ${ey} q5 4 10 0 M${rx - 5} ${ey} q5 4 10 0`} {...stroke} />
          <circle cx={x} cy={y + 8} r={2.2} fill={INK} />
        </g>
      );
    default:
      return (
        <g>
          <g className="nari-blink" style={{ transformOrigin: `${x}px ${ey}px` }}>
            <circle cx={lx} cy={ey} r={3.6} fill={INK} />
            <circle cx={rx} cy={ey} r={3.6} fill={INK} />
          </g>
          <path d={`M${x - 4.5} ${y + 8} h9`} {...stroke} />
        </g>
      );
  }
}

export interface NariProps {
  mood?: NariMood;
  /** 지정하지 않으면 지금 시각으로 정한다 */
  phase?: NariPhase;
  /** 한 변 길이(px) */
  size?: number;
  /** 지평선을 그릴지. 아주 작게 쓸 때(브랜드 표시)는 끈다 */
  horizon?: boolean;
  /** 읽어 줄 설명. 없으면 장식으로 숨긴다 */
  label?: string;
  className?: string;
}

export function Nari({ mood = "idle", phase, size = 96, horizon = true, label, className }: NariProps) {
  const current = useNariPhase();
  const p = phase ?? current;
  const body = BODY[p];
  // 빈 상태는 몸이 조금 가라앉고, 완료는 떠오른다
  const dy = mood === "empty" ? 8 : mood === "done" && p !== "day" ? -6 : 0;
  const top = body.cy - body.r + dy;
  const clipId = `nari-clip-${useId().replace(/:/g, "")}`;

  return (
    <svg
      key={`${p}-${mood}`}
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={cn("nari shrink-0 overflow-visible", className)}
      data-mood={mood}
      data-phase={p}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="-20" y="-40" width="160" height={HORIZON + 40} />
        </clipPath>
      </defs>

      {p === "night" && (
        <g fill="var(--nari-moon)">
          <circle cx="20" cy="34" r="1.8" />
          <circle cx="98" cy="24" r="2.2" />
          <circle cx="86" cy="44" r="1.4" />
        </g>
      )}

      {mood === "done" && (
        <g className="nari-rays" stroke={body.fill} strokeWidth={3} strokeLinecap="round">
          <path d={`M60 ${top - 14} v7 M${60 - body.r} ${top - 2} l5 5 M${60 + body.r} ${top - 2} l-5 5`} />
        </g>
      )}

      <g clipPath={`url(#${clipId})`}>
        <g className={`nari-body nari-${mood}`}>
          <g transform={`translate(0 ${dy})`}>
            <circle cx={body.cx} cy={body.cy} r={body.r} fill={body.fill} />
            <Face mood={mood} x={body.fx} y={body.fy} />
          </g>
        </g>
      </g>

      {mood === "sleep" && (
        <g className="nari-z" fill="var(--nari-moon)" fontWeight={700} fontFamily="inherit">
          <text x="88" y="40" fontSize="13">
            z
          </text>
          <text x="98" y="28" fontSize="10">
            z
          </text>
        </g>
      )}

      {horizon && <path d={`M14 ${HORIZON} h92`} stroke="currentColor" strokeWidth={3} strokeLinecap="round" opacity={0.55} />}
    </svg>
  );
}
