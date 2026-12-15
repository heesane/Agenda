import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { Nari, type NariMood, type NariPhase } from "./nari";

const meta = {
  title: "캐릭터/나리",
  component: Nari,
  args: { mood: "idle", hour: 13, size: 120 },
  argTypes: {
    mood: { control: "select", options: ["idle", "thinking", "done", "surprised", "empty", "sleep"] },
    phase: { control: "select", options: ["dawn", "day", "dusk", "night"] },
    weather: { control: "select", options: ["clear", "cloudy", "rain", "snow"] },
    hour: { control: { type: "range", min: 0, max: 23.75, step: 0.25 } },
  },
} satisfies Meta<typeof Nari>;
export default meta;
type Story = StoryObj<typeof meta>;

export const 기본: Story = {};

const PHASES: [NariPhase, string][] = [
  ["dawn", "아침 5~9시"],
  ["day", "낮 10~16시"],
  ["dusk", "저녁 17~20시"],
  ["night", "밤 21~4시"],
];
const MOODS: [NariMood, string][] = [
  ["idle", "기본"],
  ["thinking", "생각 중"],
  ["done", "완료"],
  ["surprised", "새 제안"],
  ["empty", "빈 상태"],
  ["sleep", "잠"],
];

export const 전체: Story = {
  name: "시간대 × 상태",
  render: function Render() {
    const [round, setRound] = useState(0);
    return (
      <div className="flex flex-col gap-4">
        <button type="button" onClick={() => setRound((r) => r + 1)} className="self-start rounded-lg border px-3 py-1.5 text-sm">
          움직임 다시 보기
        </button>
        <table className="text-center text-xs text-muted-foreground">
          <thead>
            <tr>
              <th />
              {MOODS.map(([, label]) => (
                <th key={label} className="px-2 pb-1 font-medium">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody key={round}>
            {PHASES.map(([phase, label]) => (
              <tr key={phase} className={phase === "night" ? "dark bg-background" : undefined}>
                <th className="pr-3 text-left font-medium">{label}</th>
                {MOODS.map(([mood]) => (
                  <td key={mood} className="p-1 text-muted-foreground">
                    <Nari phase={phase} mood={mood} size={88} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  },
};

export const 하루: Story = {
  name: "하루 동안의 하늘",
  render: () => (
    <div className="grid grid-cols-6 gap-3 text-center text-xs text-muted-foreground">
      {[5, 7, 10, 13, 16, 17.5, 19, 21, 23, 1, 3, 4.5].map((h) => (
        <div key={h}>
          <Nari hour={h} size={96} />
          <p className="tabular">{`${Math.floor(h)}:${h % 1 ? "30" : "00"}`.padStart(5, "0")}</p>
        </div>
      ))}
    </div>
  ),
};

export const 날씨: Story = {
  name: "날씨",
  render: () => (
    <div className="grid grid-cols-4 gap-3 text-center text-xs text-muted-foreground">
      {(["clear", "cloudy", "rain", "snow"] as const).map((w) => (
        <div key={w}>
          <Nari weather={w} hour={13} size={110} />
          <Nari weather={w} hour={23} size={110} />
          <p>{{ clear: "맑음", cloudy: "흐림", rain: "비", snow: "눈" }[w]}</p>
        </div>
      ))}
    </div>
  ),
};
