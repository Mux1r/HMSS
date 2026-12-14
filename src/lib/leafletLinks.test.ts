import assert from "node:assert/strict";
import { formatTaiwanLicenseNo, getTfdaLeafletUrl } from "./leafletLinks.ts";

assert.equal(formatTaiwanLicenseNo("01032320"), "衛署藥製字第032320號");
assert.equal(formatTaiwanLicenseNo("01058123"), "衛部藥製字第058123號");
assert.equal(formatTaiwanLicenseNo("02018752"), "衛署藥輸字第018752號");
assert.equal(formatTaiwanLicenseNo("02026500"), "衛部藥輸字第026500號");
assert.equal(formatTaiwanLicenseNo("衛署藥製字第030979號"), "衛署藥製字第030979號");

// Fallback from 10-digit NHI code
assert.equal(formatTaiwanLicenseNo(null, "AC32320100"), "衛署藥製字第032320號");
assert.equal(formatTaiwanLicenseNo("", "BC18752100"), "衛署藥輸字第018752號");
assert.equal(formatTaiwanLicenseNo("", ""), null);

const url = getTfdaLeafletUrl("01032320");
assert.equal(url, "https://mcp.fda.gov.tw/im_detail_1/%E8%A1%9B%E7%BD%B2%E8%97%A5%E8%A3%BD%E5%AD%97%E7%AC%AC032320%E8%99%9F");

console.log("leafletLinks ok");
