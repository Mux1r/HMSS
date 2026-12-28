/**
 * 主畫面圖示風格自我檢查（無框架）。執行：npm test
 * 直接執行 index.html 裡那段 script，確認網址參數、已存設定、主畫面 app 三者的優先順序。
 */
import assert from "node:assert";
import fs from "node:fs";
import vm from "node:vm";
import { homeIconLink, installPlatform } from "./homeIcon.ts";

const html = fs.readFileSync("index.html", "utf-8");
const script = html.match(/<script id="icon-style">([\s\S]*?)<\/script>/)?.[1];
assert.ok(script, "index.html 要有 icon-style script");

function boot(search: string, saved: string | null, standalone: boolean) {
  const store = new Map<string, string>(saved ? [["hmss_icon_style", saved]] : []);
  const links: Record<string, { href: string }> = {
    manifest: { href: "./manifest.json" },
    "apple-touch-icon": { href: "./apple-touch-icon.png" },
  };
  vm.runInNewContext(script!, {
    URLSearchParams,
    location: { search },
    navigator: { standalone },
    matchMedia: () => ({ matches: standalone }),
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
    document: { querySelector: (s: string) => links[s.match(/rel="([^"]+)"/)![1]] },
  });
  return { style: store.get("hmss_icon_style") ?? null, manifest: links.manifest.href, apple: links["apple-touch-icon"].href };
}

const isMascot = (r: ReturnType<typeof boot>) => r.manifest.includes("manifest-mascot.json") && r.apple.includes("mascot-192.png");

assert.ok(isMascot(boot("?icon=mascot", "pro", false)), "Safari 開專用連結：網址優先於已存設定");
assert.equal(boot("?icon=mascot", "pro", false).style, "mascot", "並寫入設定，讓畫面一致");
assert.ok(!isMascot(boot("?icon=pro", "mascot", false)), "也能用連結換回原始");
assert.equal(boot("?icon=mascot", null, true).style, "mascot", "新裝好的 app 第一次開啟：採用啟動網址");
assert.equal(boot("?icon=mascot", "pro", true).style, "pro", "之後在 app 內切換過：不被啟動網址蓋掉");
assert.ok(isMascot(boot("", "mascot", false)), "Android 用 Chrome 開啟：沿用共用的設定");
assert.ok(!isMascot(boot("", null, false)), "沒設定過：原始圖示");
assert.equal(boot("?icon=evil", null, false).style, null, "不認得的值忽略");

const manifest = JSON.parse(fs.readFileSync("public/manifest-mascot.json", "utf-8"));
const base = JSON.parse(fs.readFileSync("public/manifest.json", "utf-8"));
assert.equal(manifest.id, base.id, "兩份 manifest 是同一個 app");
assert.ok(manifest.start_url.endsWith("?icon=mascot"));
for (const icon of manifest.icons) assert.ok(fs.existsSync("public/" + icon.src.split("?")[0]), `${icon.src} 要存在`);

assert.equal(homeIconLink("https://mux1r.github.io/rixvia/index.html?code=abc#x", "mascot"), "https://mux1r.github.io/rixvia/?icon=mascot");
assert.equal(homeIconLink("https://mux1r.github.io/rixvia/", "pro"), "https://mux1r.github.io/rixvia/?icon=pro");

assert.equal(installPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)", 5), "ios");
assert.equal(installPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5), "ios", "iPad 會自稱 Mac");
assert.equal(installPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0), null, "真的 Mac");
assert.equal(installPlatform("Mozilla/5.0 (Linux; Android 16; Pixel 9)", 5), "android");
assert.equal(installPlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", 10), "windows", "觸控筆電也算 Windows");

console.log("homeIcon helpers: all assertions passed ✓");
