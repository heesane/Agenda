// assets/logo 의 SVG 마다 긴 변 512·1024 투명 PNG 를 assets/logo/png 에 만든다: node scripts/logo/png.mjs
// playwright 는 저장소 의존성이 아니라서 전역 설치본을 쓴다: NODE_PATH=$(npm root -g) node scripts/logo/png.mjs
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import fs from "node:fs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const dir = fileURLToPath(new URL("../../assets/logo/", import.meta.url));
fs.mkdirSync(dir + "png", { recursive: true });

const browser = await chromium.launch();
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".svg"))) {
  const svg = fs.readFileSync(dir + file, "utf8");
  const [, , vw, vh] = svg.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);
  for (const long of [512, 1024]) {
    const k = long / Math.max(vw, vh);
    const w = Math.round(vw * k);
    const h = Math.round(vh * k);
    const sized = svg
      .replace(/ width="\d+" height="\d+"( role)/, "$1")
      .replace("<svg ", `<svg width="${w}" height="${h}" `);
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.setContent(`<html><body style="margin:0;background:transparent">${sized}</body></html>`);
    await page.screenshot({ path: `${dir}png/${file.replace(".svg", "")}-${long}.png`, omitBackground: true });
    await page.close();
  }
}
await browser.close();
