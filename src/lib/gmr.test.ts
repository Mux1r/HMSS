import assert from "node:assert/strict";
import { stripCodeFences, formatNodeLabel } from "./gmr.ts";

assert.equal(stripCodeFences('{"a":1}'), '{"a":1}');
assert.equal(stripCodeFences('```json\n{"a":1}\n```'), '{"a":1}');
assert.equal(
  stripCodeFences('```ndjson\n{"type":"summary","text":"ok"}\n{"type":"problem","name":"p"}\n```'),
  '{"type":"summary","text":"ok"}\n{"type":"problem","name":"p"}',
);
assert.equal(stripCodeFences("  \n```\nhello\n```  "), "hello");
assert.equal(formatNodeLabel("http://127.0.0.1:8080"), "本機 127.0.0.1");
assert.equal(formatNodeLabel("https://wpb005.tail54a813.ts.net"), "WPB005");

console.log("gmr.test.ts: all checks passed");
