"use client";
// 나리: 나날의 캐릭터. 지평선 위에 반쯤 뜬 해이고, 색과 높이는 늘 같다. 시간은 뒤 하늘 색과, 하늘 길을 따라 움직이는 작은 해·달·별로 보여 준다.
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

/** 시간대마다 대표 시각. phase 만 주고 hour 를 안 주면 하늘의 해·달을 이 시각 자리에 그린다 */
const PHASE_HOUR: Record<NariPhase, number> = { dawn: 7, day: 13, dusk: 17.5, night: 23 };

/** 지금 시각(소수 시간, 예: 13.5 = 13시 30분). 서버 렌더와 첫 화면이 같도록 처음엔 낮 대표 시각으로 그리고, 마운트한 뒤 바꾼다. 5분마다 다시 본다 */
export function useSkyHour(): number {
  const [hour, setHour] = useState(PHASE_HOUR.day);
  useEffect(() => {
    const update = () => {
      const d = new Date();
      setHour(d.getHours() + d.getMinutes() / 60);
    };
    update();
    const id = setInterval(update, 5 * 60_000);
    return () => clearInterval(id);
  }, []);
  return hour;
}

const HORIZON = 92;

// 나리 몸은 늘 지평선 위에 반쯤 뜬 모습이다. 시간은 뒤 하늘의 작은 해·달·별이 보여 준다 (2026-12-15 Ted)
const BODY = { cx: 60, cy: 92, r: 34, fx: 60, fy: 76 };

/** 하늘 길 위의 자리. t=0 왼쪽 지평선, 0.5 가장 높은 곳, 1 오른쪽 지평선 */
function skyPos(t: number): [number, number] {
  return [16 + 88 * t, 46 - 30 * Math.sin(Math.PI * t)];
}

/** 낮(6~18시)에는 작은 해, 밤(18~6시)에는 초승달이 같은 길을 간다 */
function SkyObjects({ hour, id }: { hour: number; id: string }) {
  const day = hour >= 6 && hour < 18;
  const t = day ? (hour - 6) / 12 : ((hour - 18 + 24) % 24) / 12;
  const [x, y] = skyPos(t);
  if (day) {
    // 구름은 세 시간에 한 번 왼쪽에서 오른쪽으로 지나간다
    const cx = 6 + ((hour % 3) / 3) * 96;
    return (
      <g>
        <circle cx={x} cy={y} r={6.5} fill="var(--nari-daysun)" />
        <g transform={`translate(${cx} 36) scale(0.7)`} fill="var(--nari-cloud)">
          <ellipse cx="0" cy="0" rx="10" ry="6" />
          <ellipse cx="8" cy="-3" rx="8" ry="7" />
          <ellipse cx="15" cy="1" rx="7" ry="5" />
          <rect x="-6" y="0" width="26" height="6" rx="3" />
        </g>
      </g>
    );
  }
  const maskId = `${id}-moon`;
  return (
    <g fill="var(--nari-star)">
      <circle cx="20" cy="30" r="1.6" />
      <circle cx="40" cy="18" r="1.2" />
      <circle cx="98" cy="22" r="1.8" />
      <circle cx="86" cy="44" r="1.2" />
      <circle cx="106" cy="52" r="1.3" />
      <mask id={maskId}>
        <rect x="0" y="0" width="120" height="120" fill="white" />
        <circle cx={x + 4} cy={y - 3} r={6} fill="black" />
      </mask>
      <circle cx={x} cy={y} r={7} mask={`url(#${maskId})`} />
    </g>
  );
}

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
  /** 하늘 색을 정하는 시간대. 지정하지 않으면 시각(hour)으로 정한다 */
  phase?: NariPhase;
  /** 하늘의 해·달 자리를 정하는 시각(소수 시간). 지정하지 않으면 phase 의 대표 시각, 둘 다 없으면 지금 시각 */
  hour?: number;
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

export function Nari({ mood = "idle", phase, hour, size = 96, horizon = true, sky = true, label, className }: NariProps) {
  const now = useSkyHour();
  const h = hour ?? (phase ? PHASE_HOUR[phase] : now);
  const p = phase ?? phaseOf(Math.floor(h));
  const body = BODY;
  // 빈 상태는 몸이 조금 가라앉고, 완료는 떠오른다
  const dy = mood === "empty" ? 8 : mood === "done" ? -6 : 0;
  const top = body.cy - body.r + dy;
  const clipId = `nari-clip-${useId().replace(/:/g, "")}`;

  return (
    <svg
      key={mood}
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

      {sky && <SkyObjects hour={h} id={clipId} />}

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
