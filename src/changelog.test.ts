// 每次升版都要寫更新項目：最上面那筆的版本要和 package.json 相同
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { CHANGELOG } from "./changelog.ts";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
assert.equal(CHANGELOG[0].version, version, `src/changelog.ts 還沒有 v${version} 的更新項目`);
assert.ok(CHANGELOG.every((c) => c.items.length > 0), "更新項目不能是空的");
console.log("changelog ok");
