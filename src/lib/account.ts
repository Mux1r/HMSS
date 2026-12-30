// Google 登入（Supabase Auth，選填）與帳號資料同步：收藏與資料夾（user_data 資料表，RLS 限本人讀寫）。

import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { markEphemeralAccount, setDeviceRemembered } from "./device";
import { normalizeFolders, type FavoriteFolders } from "./folders";

export type { User };

/** 訂閱登入狀態；回傳取消訂閱函式。 */
export function onAuthChange(cb: (user: User | null) => void): () => void {
  supabase.auth.getSession().then(({ data }) => cb(data.session?.user ?? null));
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    cb(session?.user ?? null);
    // OAuth 回跳後網址帶 ?code=，登入完成即清掉，避免重新整理時重複交換。
    if (session && new URLSearchParams(window.location.search).has("code")) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  });
  return () => data.subscription.unsubscribe();
}

/** Supabase 專案是否已啟用 Google 登入（公開的 /auth/v1/settings）。 */
async function isGoogleEnabled(): Promise<boolean> {
  try {
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string },
    });
    if (!res.ok) return true; // 無法確認時照常嘗試，交由 Supabase 回報
    const data = await res.json();
    return !!data?.external?.google;
  } catch {
    return true;
  }
}

/**
 * 導向 Google 登入，完成後回到目前頁面。
 * remember：true＝個人裝置（一直保持登入）；false＝公用電腦（關分頁或閒置即登出，不留資料）。
 * 必須在導向前寫入，回來時 Supabase 才會把登入狀態存到對的地方。
 */
export async function signInWithGoogle(remember: boolean): Promise<void> {
  if (!(await isGoogleEnabled())) {
    throw new Error("Google 登入尚未啟用，請管理員於 Supabase 開啟 Google 登入");
  }
  setDeviceRemembered(remember);
  markEphemeralAccount(!remember);
  // 切到公用電腦模式時清掉殘留於 localStorage 的舊 auth token，避免干擾本次 session
  if (!remember) {
    try {
      for (const k of Object.keys(localStorage)) {
        if (k.startsWith("sb-") && k.endsWith("-auth-token")) localStorage.removeItem(k);
      }
    } catch {}
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.origin + window.location.pathname },
  });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  markEphemeralAccount(false);
  await supabase.auth.signOut();
}

export interface RemoteUserData {
  favorites: string[];
  favoriteFolders: FavoriteFolders | null; // null＝帳號還沒存過資料夾（或資料表還沒加這個欄位）
}

/** 讀取帳號資料；尚無資料回傳 null。 */
export async function fetchRemoteUserData(userId: string): Promise<RemoteUserData | null> {
  const { data, error } = await supabase
    .from("user_data")
    .select("*") // 用 * 而不指名 favorite_folders：還沒加欄位時也不會整個讀取失敗
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data
    ? {
        favorites: (data.favorites as string[]) || [],
        favoriteFolders: data.favorite_folders ? normalizeFolders(data.favorite_folders) : null,
      }
    : null;
}

/** 寫回帳號資料；只更新有提供的欄位。 */
export async function pushRemoteUserData(
  userId: string,
  patch: Partial<RemoteUserData>,
): Promise<void> {
  const row: Record<string, unknown> = { user_id: userId, updated_at: new Date().toISOString() };
  if (patch.favorites !== undefined) row.favorites = patch.favorites;
  const { error } = await supabase.from("user_data").upsert(row);
  if (error) throw error;
}

/**
 * 寫回收藏資料夾。單獨一次寫入：資料表還沒加 favorite_folders 欄位時只有這裡失敗，
 * 不會連帶讓收藏和金鑰同步失敗。
 */
export async function pushRemoteFolders(userId: string, folders: FavoriteFolders): Promise<void> {
  const { error } = await supabase
    .from("user_data")
    .upsert({ user_id: userId, favorite_folders: folders, updated_at: new Date().toISOString() });
  if (error) throw error;
}

/** 聯集合併（雲端順序在前，本機新增的接在後），不重複。 */
export function mergeFavorites(remote: string[], local: string[]): string[] {
  return [...new Set([...remote, ...local])];
}

// 這台裝置是否已與該帳號同步過：第一次同步時合併本機收藏，之後以雲端為準（刪除才能跨裝置生效）。
const syncedFlag = (userId: string) => `hmss_fav_synced_${userId}`;
export function hasSyncedOnDevice(userId: string): boolean {
  try {
    return localStorage.getItem(syncedFlag(userId)) === "1";
  } catch {
    return false;
  }
}
export function markSyncedOnDevice(userId: string) {
  try {
    localStorage.setItem(syncedFlag(userId), "1");
  } catch {}
}
