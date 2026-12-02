import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Button } from "./button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "./card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "./dialog";
import { Skeleton } from "./skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

const meta = {
  title: "UI/레이아웃",
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const 카드: Story = {
  render: () => (
    <Card className="w-80">
      <CardHeader>
        <CardTitle>Claude 키</CardTitle>
        <CardDescription>키는 Supabase Vault 에 암호화해 저장돼요.</CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">마지막 네 자리: ••••</CardContent>
      <CardFooter className="gap-2">
        <Button size="sm">바꾸기</Button>
        <Button size="sm" variant="ghost">
          지우기
        </Button>
      </CardFooter>
    </Card>
  ),
};

export const 탭: Story = {
  render: () => (
    <Tabs defaultValue="week" className="w-80">
      <TabsList>
        <TabsTrigger value="week">주</TabsTrigger>
        <TabsTrigger value="month">월</TabsTrigger>
      </TabsList>
      <TabsContent value="week" className="pt-3 text-sm">이번 주 일정 7개</TabsContent>
      <TabsContent value="month" className="pt-3 text-sm">이번 달 일정 23개</TabsContent>
    </Tabs>
  ),
};

export const 대화상자: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" />}>항목 지우기</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>이 일정을 지울까요?</DialogTitle>
          <DialogDescription>연결된 알림도 함께 지워져요.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="destructive">지우기</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
};

export const 뼈대: Story = {
  render: () => (
    <div className="flex w-80 flex-col gap-2">
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-2/3" />
    </div>
  ),
};
