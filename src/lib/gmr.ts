// 院內 GMR AI 呼叫（透過 HIS Bridge 叢集：院內直連／Tailscale 免 PIN，院外 Funnel 走 X-OR-PIN）。
export type AiProvider = "gmr" | "groq";

const PROVIDER_STORAGE = "hmss_ai_provider";
const PIN_STORAGE = "hmss_his_pin";

export const HIS_CLUSTER_NODES = [
  "https://wpb005.tail54a813.ts.net",
  "https://wpb128.tail54a813.ts.net",
  "https://wpb265.tail54a813.ts.net",
  "https://wpi018.tail54a813.ts.net",
];
const LOCAL_BRIDGE_NODE = "http://127.0.0.1:8080";
const ACTIVE_NODE_TTL_MS = 3 * 60 * 1000;

let cachedNode: { url: string; at: number } | null = null;

export class GmrPinError extends Error {
  locked: boolean;
  constructor(message: string, locked = false) {
    super(message);
    this.locked = locked;
  }
}

export class GmrConnectError extends Error {}

export function loadAiProvider(): AiProvider {
  try {
    const v = localStorage.getItem(PROVIDER_STORAGE);
    if (v === "groq" || v === "gmr") return v;
  } catch {}
  return "gmr";
}

export function saveAiProvider(provider: AiProvider) {
  try {
    localStorage.setItem(PROVIDER_STORAGE, provider);
  } catch {}
}

/** 輸入 PIN 的畫面先不出現；之後要用改成 true 就好 */
export const GMR_PIN_SCREEN = false;

// PIN：勾了「記住」存 localStorage，沒勾只留到關掉這個分頁。
export function loadGmrPin(): string {
  try {
    return sessionStorage.getItem(PIN_STORAGE) ?? localStorage.getItem(PIN_STORAGE) ?? "";
  } catch {
    return "";
  }
}

export function isGmrPinKept(): boolean {
  try {
    return !!localStorage.getItem(PIN_STORAGE);
  } catch {
    return false;
  }
}

export function saveGmrPin(pin: string, keep: boolean) {
  clearGmrPin();
  try {
    if (pin) (keep ? localStorage : sessionStorage).setItem(PIN_STORAGE, pin);
  } catch {}
}

export function clearGmrPin() {
  try {
    localStorage.removeItem(PIN_STORAGE);
    sessionStorage.removeItem(PIN_STORAGE);
    cachedNode = null;
  } catch {}
}

export function formatNodeLabel(url: string): string {
  if (url.includes("127.0.0.1") || url.includes("localhost")) return "本機 127.0.0.1";
  const m = url.match(/^https?:\/\/([^./]+)/i);
  return m ? m[1].toUpperCase() : url;
}

/** 清除模型偶爾多包的 Markdown code fence 與前後空白，方便 JSON / NDJSON 解析。 */
export function stripCodeFences(raw: string): string {
  let s = (raw || "").trim();
  const fenced = s.match(/^```(?:json|ndjson|jsonl)?\s*\r?\n([\s\S]*?)\r?\n```$/i);
  if (fenced) s = fenced[1].trim();
  return s;
}

function pinErrorFor(status: number, pin: string, serverMsg?: string): GmrPinError {
  if (!GMR_PIN_SCREEN) return new GmrPinError("院外連不到院內 GMR，請到「設定 → AI 引擎」改用 Groq");
  if (status === 429) {
    return new GmrPinError(serverMsg || "存取密碼錯誤次數過多，請稍後再試", true);
  }
  return new GmrPinError(
    pin.trim()
      ? "PIN 不正確"
      : "院外使用院內 GMR 需要輸入 PIN",
  );
}

function candidateNodes(exclude?: string): string[] {
  const list = HIS_CLUSTER_NODES.filter((u) => u !== exclude);
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  if (LOCAL_BRIDGE_NODE !== exclude) list.unshift(LOCAL_BRIDGE_NODE);
  return list;
}

function firstResolved<T>(promises: Promise<T>[]): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (promises.length === 0) {
      reject(new GmrConnectError("沒有可用的院內節點"));
      return;
    }
    let pending = promises.length;
    let settled = false;
    let lastErr: unknown = null;
    for (const p of promises) {
      p.then(
        (val) => {
          if (!settled) {
            settled = true;
            resolve(val);
          }
        },
        (err) => {
          if (!(lastErr instanceof GmrPinError)) lastErr = err;
          pending -= 1;
          if (!settled && pending === 0) {
            reject(lastErr || new GmrConnectError("無法連上任何院內 HIS Bridge 節點"));
          }
        },
      );
    }
  });
}

export interface GmrProbeResult {
  nodeUrl: string;
  role: string;
  isFunnel: boolean;
  requirePin: boolean;
}

async function probeSingleNode(url: string, pin: string, timeoutMs = 3000): Promise<GmrProbeResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = {};
    if (pin.trim()) headers["X-OR-PIN"] = pin.trim();
    const res = await fetch(`${url}/api/auth`, { signal: controller.signal, headers });
    const data = await res.json().catch(() => ({} as any));
    if (res.status === 401 || res.status === 429) {
      throw pinErrorFor(res.status, pin, data?.error);
    }
    if (!res.ok) {
      throw new GmrConnectError(data?.error || `HTTP ${res.status}`);
    }
    return {
      nodeUrl: url,
      role: String(data?.role || ""),
      isFunnel: Boolean(data?.isFunnel),
      requirePin: Boolean(data?.requirePin),
    };
  } catch (err) {
    if (err instanceof GmrPinError || err instanceof GmrConnectError) throw err;
    throw new GmrConnectError("無法連線");
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyGmrConnection(pin: string): Promise<GmrProbeResult> {
  const nodes = candidateNodes();
  const res = await firstResolved(nodes.map((u) => probeSingleNode(u, pin, 3500)));
  cachedNode = { url: res.nodeUrl, at: Date.now() };
  return res;
}

export async function resolveGmrNode(pin: string = loadGmrPin(), exclude?: string): Promise<string> {
  return resolveActiveNode(pin, exclude);
}

async function resolveActiveNode(pin: string, exclude?: string): Promise<string> {
  if (!exclude && cachedNode && Date.now() - cachedNode.at < ACTIVE_NODE_TTL_MS) {
    return cachedNode.url;
  }
  const nodes = candidateNodes(exclude);
  const res = await firstResolved(nodes.map((u) => probeSingleNode(u, pin, 3000)));
  cachedNode = { url: res.nodeUrl, at: Date.now() };
  return res.nodeUrl;
}

async function postGmrToNode(
  nodeUrl: string,
  prompt: string,
  context: string,
  pin: string,
  timeoutMs = 120_000,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (pin.trim()) headers["X-OR-PIN"] = pin.trim();

  try {
    let res = await fetch(`${nodeUrl}/api/gmr/chat`, {
      method: "POST",
      headers,
      signal: controller.signal,
      body: JSON.stringify({ prompt, context }),
    });

    // 相容尚未更新至 v1.20.0 的叢集節點：若 /api/gmr/chat 回 404，自動退回 /api/gmr/briefing
    if (res.status === 404) {
      res = await fetch(`${nodeUrl}/api/gmr/briefing`, {
        method: "POST",
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          extraNotes: context.trim() || " ",
          promptText: prompt,
        }),
      });
    }

    const data = await res.json().catch(() => ({} as any));
    if (res.status === 401 || res.status === 429) {
      cachedNode = null;
      throw pinErrorFor(res.status, pin, data?.error);
    }
    if (!res.ok) {
      throw new Error(data?.error || `GMR 服務錯誤 (${res.status})`);
    }
    const output = typeof data?.output === "string" ? data.output : "";
    if (!output.trim()) throw new Error("院內 GMR 未回傳內容，請重試");
    return stripCodeFences(output);
  } catch (err: any) {
    if (err instanceof GmrPinError) throw err;
    if (err?.name === "AbortError") throw new Error("院內 GMR 回應逾時，請稍後再試");
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function gmrChat(
  prompt: string,
  context: string,
  pin: string = loadGmrPin(),
): Promise<string> {
  const primary = await resolveActiveNode(pin);
  try {
    return await postGmrToNode(primary, prompt, context, pin);
  } catch (err: any) {
    if (err instanceof GmrPinError) throw err;
    if (String(err?.message || "").includes("逾時")) throw err;
    // 單一節點失敗時嘗試故障轉移到其他叢集節點一次
    cachedNode = null;
    try {
      const backup = await resolveActiveNode(pin, primary);
      return await postGmrToNode(backup, prompt, context, pin);
    } catch (backupErr) {
      if (backupErr instanceof GmrPinError) throw backupErr;
      throw err;
    }
  }
}
