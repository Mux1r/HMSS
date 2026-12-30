/**
 * 純函式自我檢查（無框架）。執行：npm test
 * Node 24 原生支援 TS 型別剝離，可直接 node 執行。
 */
import assert from "node:assert";
import {
  atcMatches,
  looksLikeAtc,
  isPediatricContext,
  normalizeIngredient,
  ingredientMatches,
  isClinicalTrialDrug,
  inferMedRoutes,
  parseRecommendation,
  diffMedications,
} from "./formulary.ts";

// --- atcMatches ---
assert.equal(atcMatches("N02BE01", "N02BE01"), true, "精確相等");
assert.equal(atcMatches("N02BE01N02AJ13", "N02BE01"), true, "合併製劑多碼包含");
assert.equal(atcMatches("D10", "N02BE01"), false, "完全不同");
assert.equal(atcMatches("N02BE01", "N02"), false, "AI 碼太短(<5)不前綴比對");
assert.equal(atcMatches("", "N02BE01"), false, "院內無碼");

// --- looksLikeAtc ---
assert.equal(looksLikeAtc("N02BE01"), true);
assert.equal(looksLikeAtc("D10"), true);
assert.equal(looksLikeAtc("口服"), false);
assert.equal(looksLikeAtc("Acetaminophen"), false);

// --- normalizeIngredient / ingredientMatches ---
assert.equal(normalizeIngredient("Metformin HCl"), "metformin", "去鹽類");
assert.equal(normalizeIngredient("Amlodipine(脈優)"), "amlodipine", "去括號註記");
assert.equal(normalizeIngredient("Valproic acid"), "valproate", "-ic acid → -ate");
assert.equal(normalizeIngredient("Paracetamol"), "acetaminophen", "INN → 標準名");
assert.equal(normalizeIngredient("Co-amoxiclav"), "amoxicillin clavulanate", "複方別名");
assert.equal(normalizeIngredient("Sodium Chloride"), "sodium chloride", "去鹽後為空則保留");
assert.equal(normalizeIngredient("Metformin 500 mg"), "metformin", "去劑量");
assert.equal(normalizeIngredient("Vitamin K1"), "phytonadione", "字母後數字保留");

assert.equal(ingredientMatches(["Amoxicillin + Clavulanic acid"], "Amoxicillin/Clavulanate"), true, "複方寫法不同");
assert.equal(ingredientMatches(["Salbutamol sulfate"], "Albuterol"), true, "USAN ↔ INN");
assert.equal(ingredientMatches(["Metformin Hydrochloride"], "Metformin"), true, "鹽類不同");
assert.equal(ingredientMatches(["Sodium Chloride 0.9%"], "Sodium chloride"), true, "純鹽類成分");
assert.equal(ingredientMatches(["Hydralazine"], "Hydroxyzine"), false, "名稱相近但不同藥");
assert.equal(ingredientMatches(["Amlodipine"], "Nifedipine"), false, "同類不同藥");
assert.equal(ingredientMatches([undefined, ""], "Metformin"), false, "空欄位");
assert.equal(ingredientMatches(["Amoxicillin trihydrate + Potassium clavulanate"], "Amoxicillin/Clavulanate"), true, "水合物與鹽類");
assert.equal(ingredientMatches(["Potassium clavulanate / Amoxicillin trihydrate"], "Amoxicillin/Clavulanate"), true, "複方順序顛倒");
assert.equal(ingredientMatches(["Levocetirizine dihydrochloride"], "Levocetirizine"), true, "dihydrochloride");
assert.equal(ingredientMatches(["Mometasone furoate"], "Mometasone"), true, "furoate 酯類");
assert.equal(ingredientMatches(["Cefuroxime axetil"], "Cefuroxime"), true, "axetil 前藥酯");
assert.equal(ingredientMatches(["Niraparib tosylate monohydrate"], "Niraparib"), true, "tosylate");
assert.equal(ingredientMatches(["N-Acetylcysteine 600mg"], "Acetylcysteine"), true, "N-acetylcysteine 同義");
assert.equal(ingredientMatches(["Cephalexin 500mg"], "Cefalexin"), true, "ceph/cef 拼法統一");
assert.equal(ingredientMatches(["Amoxicillin 500mg"], "Amoxicillin/Clavulanate"), false, "單成分不應誤配複方建議");

// --- isClinicalTrialDrug / inferMedRoutes ---
assert.equal(isClinicalTrialDrug({ code: "ZTEST", brandName: "★[試]Study Drug/Placebo" }), true, "臨床試驗藥標記");
assert.equal(isClinicalTrialDrug({ code: "ZAVA", brandName: "Avastin 100mg/4mL Inj" }), false, "正式 Z* 標靶藥");
assert.deepEqual(inferMedRoutes({ code: "EFTN25", brandName: "Fentanyl Patch 25mcg/hr" }), ["貼片"], "E* 貼片歸類貼片");
assert.deepEqual(inferMedRoutes({ code: "STRV", atcCode: "S02AA16", brandName: "Tarivid Otic Solution" }), ["耳用"], "S* 耳滴劑歸類耳用");
assert.deepEqual(inferMedRoutes({ code: "EBMN5", atcCode: "R01AD09", brandName: "Nasonex Nasal Spray" }), ["吸入"], "E* 鼻噴劑歸類吸入");
assert.deepEqual(inferMedRoutes({ code: "ZAVA", brandName: "Avastin 100mg Inj" }), ["針劑"], "Z* 針劑");
assert.deepEqual(inferMedRoutes({ code: "ZZEJ", brandName: "Zejula 100mg Cap" }), ["口服"], "Z* 口服");
assert.deepEqual(inferMedRoutes({ code: "OERY", atcCode: "S01AA17", brandName: "Erythromycin Eye Ointment" }), ["眼用"], "眼藥膏只歸眼用不混外用");

// --- parseRecommendation (DDx / followup / code) ---
const ddxRec = parseRecommendation([
  '{"type":"summary","text":"右耳痛常見為外耳炎或中耳炎，需先確認耳道與鼓膜症狀。"}',
  '{"type":"ddx","name":"急性外耳炎","clue":"牽拉耳廓或按壓耳珠劇痛、耳道腫脹"}',
  '{"type":"ddx","name":"急性中耳炎","clue":"伴隨上呼吸道症狀、耳悶聽力下降、發燒"}',
  '{"type":"redflag","text":"乳突紅腫壓痛、顏面神經麻痺或高燒寒顫"}',
  '{"type":"question","text":"拉耳殼或壓耳珠更痛"}',
  '{"type":"question","text":"最近游泳或掏耳朵"}',
  '{"type":"followup","text":"若對 Penicillin 過敏"}',
  '{"type":"drug","code":"STRV","name":"Ofloxacin","zh":"歐氟沙星","route":"耳用","atc":"S02AA16","tier":"首選","reason":"局部廣效耳滴劑"}',
].join("\n"));
assert.equal(ddxRec.ddx.length, 2);
assert.equal(ddxRec.ddx[0].name, "急性外耳炎");
assert.deepEqual(ddxRec.redFlags, ["乳突紅腫壓痛、顏面神經麻痺或高燒寒顫"]);
assert.deepEqual(ddxRec.questions, ["拉耳殼或壓耳珠更痛", "最近游泳或掏耳朵"]);
assert.deepEqual(ddxRec.followups, ["若對 Penicillin 過敏"]);
assert.equal(ddxRec.groups[0].drugs[0].code, "STRV", "解析 Grounded RAG 藥品碼");

// --- parseRecommendation ---
const ndjson = [
  '```json',
  '{"type":"summary","text":"整體策略"}',
  '{"type":"problem","name":"高血壓"}',
  '{"type":"drug","name":"Amlodipine","zh":"脈優","route":"口服","atc":"c08ca01","tier":"首選","reason":"CCB"},',
  '{"type":"drug","name":"Losartan","route":"口服","atc":"N/A","tier":"替代","reason":"ARB"}',
  '{"type":"problem","name":"脂肪肝"}',
  '{"type":"advice","text":"減重與飲食控制"}',
  '{"type":"drug","name":"Metfor',
].join("\n");
const rec = parseRecommendation(ndjson);
assert.deepEqual(rec.summary, ["整體策略"]);
assert.equal(rec.groups.length, 2);
assert.equal(rec.groups[0].problem, "高血壓");
assert.equal(rec.groups[0].drugs.length, 2);
assert.equal(rec.groups[0].drugs[0].atc, "C08CA01", "ATC 轉大寫");
assert.equal(rec.groups[0].drugs[0].zh, "脈優");
assert.equal(rec.groups[0].drugs[1].atc, "", "非 ATC 樣式清空");
assert.equal(rec.groups[0].drugs[1].tier, "替代");
assert.deepEqual(rec.groups[1].advice, ["減重與飲食控制"]);
assert.equal(rec.groups[1].drugs.length, 0, "串流中未完成的行略過");
assert.equal(parseRecommendation('{"type":"drug","name":"X"}').groups[0].problem, "整體建議", "無問題時歸入整體建議");
const dup = parseRecommendation([
  '{"type":"problem","name":"發燒"}',
  '{"type":"drug","name":"Acetaminophen"}',
  '{"type":"problem","name":"頭痛"}',
  '{"type":"drug","name":"acetaminophen"}',
  '{"type":"drug","name":"Ibuprofen"}',
  '{"type":"drug","name":"Ibuprofen"}',
].join("\n"));
assert.deepEqual(dup.groups[1].drugs.map((d) => d.name), ["Ibuprofen"], "後面問題重複的成分不再列卡片，同組重複也略過");
assert.deepEqual(dup.groups[1].advice, ["與上方相同的建議用藥：acetaminophen（見「發燒」）"], "改以一行提示指向第一次出現的問題");

// --- isPediatricContext ---
assert.equal(isPediatricContext("3歲男童發燒"), true, "幼齡");
assert.equal(isPediatricContext("小兒咳嗽"), true, "兒科關鍵字");
assert.equal(isPediatricContext("6個月大嬰兒"), true, "月大");
assert.equal(isPediatricContext("65歲高血壓"), false, "高齡非兒科");
assert.equal(isPediatricContext("成人發燒"), false, "成人");

// --- diffMedications ---
assert.deepEqual(
  diffMedications(
    [{ id: "A", g: "x" }, { id: "B", g: "y" }, { id: "C", g: "z" }],
    [{ id: "A", g: "x" }, { id: "B", g: "y2" }, { id: "D", g: "w" }],
  ),
  { added: 1, changed: 1, removed: 1 },
  "新增 D、修改 B、刪除 C",
);

console.log("formulary helpers: all assertions passed ✓");
