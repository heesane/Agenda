import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Badge } from "./badge";
import { Checkbox } from "./checkbox";
import { Input } from "./input";
import { Label } from "./label";
import { Switch } from "./switch";
import { Textarea } from "./textarea";

const meta = {
  title: "UI/입력 요소",
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const 텍스트: Story = {
  render: () => (
    <div className="flex w-72 flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="title">제목</Label>
        <Input id="title" placeholder="예: 내일 3시 치과" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="notes">메모</Label>
        <Textarea id="notes" placeholder="보험증 챙기기" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="bad">잘못된 값</Label>
        <Input id="bad" aria-invalid defaultValue="25:00" />
      </div>
    </div>
  ),
};

export const 켜고끄기: Story = {
  name: "스위치·체크박스",
  render: () => (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Switch id="push" defaultChecked />
        <Label htmlFor="push">푸시 알림</Label>
      </div>
      <div className="flex items-center gap-3">
        <Switch id="ai" />
        <Label htmlFor="ai">AI 준비 알림</Label>
      </div>
      <div className="flex items-center gap-3">
        <Checkbox id="agree" defaultChecked />
        <Label htmlFor="agree">하루 종일</Label>
      </div>
    </div>
  ),
};

export const 배지: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {(["default", "secondary", "outline", "destructive"] as const).map((variant) => (
        <Badge key={variant} variant={variant}>
          {variant}
        </Badge>
      ))}
    </div>
  ),
};
