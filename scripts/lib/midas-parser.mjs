/**
 * 純 Node.js 唯讀解析器：Delphi MIDAS / DataSnap Binary DataPacket (magic 96 19 E0 BD)
 * 供直接讀取醫院 O:\runtime\EXE\os99_* 與 temp\local\*.data 靜態快取檔（免 DCOM、零外部套件）。
 */

import { readFile } from 'node:fs/promises';

const big5Decoder = new TextDecoder('big5');

function decodeBig5(buf, start, end) {
  let e = end;
  while (e > start && buf[e - 1] === 0) e--;
  if (e <= start) return '';
  return big5Decoder.decode(buf.subarray(start, e)).trim();
}

function decodeBcd18(buf, offset) {
  const prec = buf[offset];
  const sp = buf[offset + 1];
  const neg = (sp & 0x80) !== 0;
  const dec = sp & 0x3f;
  let digits = '';
  for (let i = 2; i < 18; i++) {
    const b = buf[offset + i];
    digits += ((b >> 4) & 0x0f).toString(10);
    digits += (b & 0x0f).toString(10);
  }
  let s = digits.slice(0, prec);
  if (dec > 0) {
    if (s.length <= dec) s = '0'.repeat(dec - s.length + 1) + s;
    s = s.slice(0, s.length - dec) + '.' + s.slice(s.length - dec);
  }
  s = s.replace(/^0+(?=\d)/, '') || '0';
  if (s.startsWith('.')) s = '0' + s;
  return neg ? '-' + s : s;
}

// Delphi TDate: days since 0001-01-01 (1-based)
function decodeTDate(days) {
  if (!Number.isFinite(days) || days <= 0 || days > 1500000) return null;
  // 0001-01-01 to 1970-01-01 is 719162 days
  const ms = (days - 719163) * 86400000;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return null;
  const yyyy = String(d.getUTCFullYear()).padStart(4, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function readOptValue(buf, pos) {
  const avalSize = buf.readUInt16LE(pos);
  const avalType = buf.readUInt16LE(pos + 2);
  pos += 4;
  const baseT = avalType & 0x3f;
  const isVar = (avalType & 0x40) !== 0;
  const isArr = (avalType & 0x80) !== 0;

  if (isArr) {
    const cnt = buf.readUInt32LE(pos);
    pos += 4 + cnt * avalSize;
    return { val: null, pos };
  }
  if (isVar) {
    let vlen = 0;
    if (avalSize === 1) { vlen = buf[pos]; pos += 1; }
    else if (avalSize === 2) { vlen = buf.readUInt16LE(pos); pos += 2; }
    else if (avalSize === 4) { vlen = buf.readUInt32LE(pos); pos += 4; }
    const val = baseT === 9 ? decodeBig5(buf, pos, pos + vlen) : null;
    return { val, pos: pos + vlen };
  }
  let val = null;
  if (baseT === 1 && avalSize === 2) val = buf.readInt16LE(pos);
  else if (baseT === 1 && avalSize === 4) val = buf.readInt32LE(pos);
  else if (baseT === 2 && avalSize === 2) val = buf.readUInt16LE(pos);
  else if (baseT === 2 && avalSize === 4) val = buf.readUInt32LE(pos);
  else if (baseT === 3 && avalSize === 2) val = buf.readUInt16LE(pos) !== 0;
  return { val, pos: pos + avalSize };
}

/**
 * 解析記憶體中的 MIDAS Binary DataPacket Buffer
 * @param {Buffer} buf
 * @returns {{ cols: Array<{name:string, size:number, type:number, opts:Record<string,any>}>, rows: Array<Record<string,any>> }}
 */
export function parseMidasBuffer(buf) {
  if (buf.length < 24 || buf[0] !== 0x96 || buf[1] !== 0x19 || buf[2] !== 0xe0 || buf[3] !== 0xbd) {
    throw new Error('非合法 Delphi MIDAS Binary DataPacket（magic 不符）');
  }

  const hdrSize = buf.readUInt32LE(8);
  const colCount = buf.readUInt16LE(12);
  const rowCount = buf.readUInt32LE(14);
  let pos = hdrSize;

  const cols = [];
  for (let i = 0; i < colCount; i++) {
    const nameLen = buf[pos++];
    const name = decodeBig5(buf, pos, pos + nameLen);
    pos += nameLen;
    const size = buf.readUInt16LE(pos);
    const type = buf.readUInt16LE(pos + 2);
    const optCount = buf.readUInt16LE(pos + 6);
    pos += 8;
    const opts = {};
    for (let j = 0; j < optCount; j++) {
      const olen = buf[pos++];
      const oname = decodeBig5(buf, pos, pos + olen);
      pos += olen;
      const opt = readOptValue(buf, pos);
      opts[oname] = opt.val;
      pos = opt.pos;
    }
    cols.push({ name, size, type, opts });
  }

  // Table-level optional params
  const toptCount = buf.readUInt16LE(pos);
  pos += 2;
  for (let j = 0; j < toptCount; j++) {
    const olen = buf[pos++];
    pos += olen;
    const opt = readOptValue(buf, pos);
    pos = opt.pos;
  }

  const rows = [];
  const statusBytesLen = Math.ceil(colCount / 4);

  for (let r = 0; r < rowCount; r++) {
    if (pos >= buf.length) break;
    pos += 1; // row status byte
    const colStatusesOffset = pos;
    pos += statusBytesLen;

    const row = {};
    for (let i = 0; i < colCount; i++) {
      const st = (buf[colStatusesOffset + (i >> 2)] >> ((i & 3) * 2)) & 0x03;
      const col = cols[i];
      if (st === 1 || st === 2) {
        row[col.name] = null;
        continue;
      }

      const baseT = col.type & 0x3f;
      const isVar = (col.type & 0x40) !== 0;

      if (isVar) {
        let vlen = 0;
        if (col.size === 1) { vlen = buf[pos]; pos += 1; }
        else if (col.size === 2) { vlen = buf.readUInt16LE(pos); pos += 2; }
        else if (col.size === 4) { vlen = buf.readUInt32LE(pos); pos += 4; }
        if (baseT === 9) {
          row[col.name] = decodeBig5(buf, pos, pos + vlen);
        } else if (baseT === 10 && (col.opts.SUBTYPE === 'Text' || col.opts.SUBTYPE === 'Memo')) {
          row[col.name] = decodeBig5(buf, pos, pos + vlen);
        } else {
          row[col.name] = null;
        }
        pos += vlen;
      } else {
        // Delphi MIDAS fldBCD (baseT === 5) 固定佔 18 bytes（Precision + SignScale + 16B Fraction）
        const readLen = baseT === 5 ? 18 : col.size;
        if (baseT === 1) {
          if (col.size === 1) row[col.name] = buf.readInt8(pos);
          else if (col.size === 2) row[col.name] = buf.readInt16LE(pos);
          else if (col.size === 4) row[col.name] = buf.readInt32LE(pos);
          else row[col.name] = null;
        } else if (baseT === 2) {
          if (col.size === 2) row[col.name] = buf.readUInt16LE(pos);
          else if (col.size === 4) row[col.name] = buf.readUInt32LE(pos);
          else row[col.name] = null;
        } else if (baseT === 3) {
          row[col.name] = col.size === 2 ? buf.readUInt16LE(pos) !== 0 : buf[pos] !== 0;
        } else if (baseT === 4 && col.size === 8) {
          row[col.name] = buf.readDoubleLE(pos);
        } else if (baseT === 5) {
          row[col.name] = decodeBcd18(buf, pos);
        } else if (baseT === 6 && col.size === 4) {
          row[col.name] = decodeTDate(buf.readInt32LE(pos));
        } else {
          row[col.name] = null;
        }
        pos += readLen;
      }
    }
    rows.push(row);
  }

  return { cols, rows };
}

/**
 * 唯讀讀取並解析 MIDAS Binary 檔案
 * @param {string} filePath
 */
export async function parseMidasFile(filePath) {
  const buf = await readFile(filePath);
  return parseMidasBuffer(buf);
}
