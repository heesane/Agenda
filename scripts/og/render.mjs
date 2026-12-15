// OG 이미지(1200×630)를 og.html 에서 다시 찍는다: node scripts/og/render.mjs
// playwright 는 저장소 의존성이 아니라서 전역 설치본을 쓴다: NODE_PATH=$(npm root -g) node scripts/og/render.mjs
// 결과는 src/app/opengraph-image.png. 그림을 바꾸면 og.html 을 고치고 이걸 다시 돌린다.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "../../src/app/opengraph-image.png");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(`file://${join(here, "og.html")}`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out, type: "png" });
await browser.close();
console.log(out);
