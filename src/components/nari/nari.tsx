"use client";
// 나리: 나날의 캐릭터. 지평선 위의 해이고, 나리 색은 늘 같다. 시간대는 해의 높이와 뒤 하늘 색(밤엔 별)으로 보여 준다.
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

// 시간대별 몸: 원의 중심·반지름, 얼굴 기준점. 나리 색은 늘 같고, 시간대는 높이와 뒤 하늘 색으로 보여 준다 (2026-12-15 Ted)
const BODY: Record<NariPhase, { cx: number; cy: number; r: number; fx: number; fy: number }> = {
  dawn: { cx: 60, cy: 92, r: 34, fx: 60, fy: 76 },
  day: { cx: 60, cy: 60, r: 30, fx: 60, fy: 60 },
  dusk: { cx: 60, cy: 102, r: 34, fx: 60, fy: 82 },
  night: { cx: 60, cy: 92, r: 34, fx: 60, fy: 76 },
};

const INK = "var(--nari-ink)";
const stroke = { stroke: INK, strokeWidth: 3, strokeLinecap: "round" as const, fill: "none" };

// 눈은 세로로 긴 콩 모양에 흰 빛 하나, 양 볼에 옅은 볼터치 (2026-12-15 Ted 가 고른 "반짝 콩눈")
function Bean({ cx, cy, scale = 1 }: { cx: number; cy: number; scale?: number }) {
  return (
    <g>
      <ellipse cx={cx} cy={cy} rx={3.4 * scale} ry={4.8 * scale} fill={INK} />
      <circle cx={cx + 1.2 * scale} cy={cy - 1.8 * scale} r={1.3 * scale} fill="white" />
    </g>
  );
}

function Face({ mood, x, y }: { mood: NariMood; x: number; y: number }) {
  const lx = x - 12;
  const rx = x + 12;
  const ey = y - 2;
  const cheeks = (
    <g fill="var(--nari-cheek)">
      <ellipse cx={x - 19} cy={y + 8} rx={5.5} ry={3.2} />
      <ellipse cx={x + 19} cy={y + 8} rx={5.5} ry={3.2} />
    </g>
  );
  const smile = <path d={`M${x - 3.5} ${y + 6.5} q3.5 3 7 0`} {...stroke} strokeWidth={2.4} />;
  switch (mood) {
    case "thinking":
      return (
        <g>
          {cheeks}
          <Bean cx={lx + 2} cy={ey - 2} />
          <Bean cx={rx + 2} cy={ey - 2} />
          <circle cx={x + 1} cy={y + 8} r={1.8} fill={INK} />
        </g>
      );
    case "done":
      return (
        <g>
          {cheeks}
          <path d={`M${lx - 5} ${ey + 1} q5 -6 10 0 M${rx - 5} ${ey + 1} q5 -6 10 0`} {...stroke} />
          <path d={`M${x - 5} ${y + 6} q5 5 10 0`} {...stroke} strokeWidth={2.6} />
        </g>
      );
    case "surprised":
      return (
        <g>
          {cheeks}
          <Bean cx={lx} cy={ey - 1} scale={1.2} />
          <Bean cx={rx} cy={ey - 1} scale={1.2} />
          <ellipse cx={x} cy={y + 9} rx={2.8} ry={3.4} fill="none" stroke={INK} strokeWidth={2.4} />
        </g>
      );
    case "empty":
      return (
        <g>
          {cheeks}
          <Bean cx={lx - 3} cy={ey + 1} scale={0.9} />
          <Bean cx={rx - 3} cy={ey + 1} scale={0.9} />
        </g>
      );
    case "sleep":
      return (
        <g>
          {cheeks}
          <path d={`M${lx - 5} ${ey} q5 4 10 0 M${rx - 5} ${ey} q5 4 10 0`} {...stroke} />
          <circle cx={x} cy={y + 8} r={2} fill={INK} />
        </g>
      );
    default:
      return (
        <g>
          {cheeks}
          <g className="nari-blink" style={{ transformOrigin: `${x}px ${ey}px` }}>
            <Bean cx={lx} cy={ey} />
            <Bean cx={rx} cy={ey} />
          </g>
          {smile}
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
  /** 지평선을 그릴지. 아주 작게 쓸 때는 끈다 */
  horizon?: boolean;
  /** 시간대 하늘 배경(둥근 사각형)을 깔지. 글줄 안에 작게 넣을 때는 끈다 */
  sky?: boolean;
  /** 읽어 줄 설명. 없으면 장식으로 숨긴다 */
  label?: string;
  className?: string;
}

export function Nari({ mood = "idle", phase, size = 96, horizon = true, sky = true, label, className }: NariProps) {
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

      {sky && <rect x="2" y="2" width="116" height="116" rx="28" fill={`var(--nari-sky-${p})`} />}

      {p === "night" && (
        <g fill="var(--nari-star)">
          <circle cx="20" cy="34" r="1.8" />
          <circle cx="98" cy="24" r="2.2" />
          <circle cx="86" cy="44" r="1.4" />
        </g>
      )}

      {mood === "done" && (
        <g className="nari-rays" stroke="var(--nari-sun)" strokeWidth={3} strokeLinecap="round">
          <path d={`M60 ${top - 14} v7 M${60 - body.r} ${top - 2} l5 5 M${60 + body.r} ${top - 2} l-5 5`} />
        </g>
      )}

      <g clipPath={`url(#${clipId})`}>
        <g className={`nari-body nari-${mood}`}>
          <g transform={`translate(0 ${dy})`}>
            <circle cx={body.cx} cy={body.cy} r={body.r} fill="var(--nari-sun)" />
            <Face mood={mood} x={body.fx} y={body.fy} />
          </g>
        </g>
      </g>

      {mood === "sleep" && (
        <g className="nari-z" fill="var(--nari-star)" fontWeight={700} fontFamily="inherit">
          <text x="88" y="40" fontSize="13">
            z
          </text>
          <text x="98" y="28" fontSize="10">
            z
          </text>
        </g>
      )}

      {horizon && <path d={`M14 ${HORIZON} h92`} stroke={sky && p === "night" ? "var(--nari-star)" : "currentColor"} strokeWidth={3} strokeLinecap="round" opacity={0.55} />}
    </svg>
  );
}
