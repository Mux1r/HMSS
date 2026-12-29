export type IconStyle = "pro" | "mascot";

export type InstallPlatform = "ios" | "android" | "windows";

/** 決定顯示哪一套重新安裝步驟；其他系統（Mac、Linux）沒有準備步驟，回傳 null。 */
export function installPlatform(userAgent: string, maxTouchPoints: number): InstallPlatform | null {
  if (/Android/i.test(userAgent)) return "android";
  // iPad 的 Safari 會自稱 Mac，用觸控點數分辨
  if (/iPad|iPhone|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return "ios";
  if (/Windows/.test(userAgent)) return "windows";
  return null;
}

/** 給 Safari 開的專用連結；iPhone 主畫面 app 與 Safari 的設定不共用，只能靠網址帶過去。 */
export function homeIconLink(href: string, style: IconStyle): string {
  return new URL(`./?icon=${style}`, href).href;
}

/** 舊網址的搬家頁按過來會帶 ?moved=：app 是從已安裝的舊 app 開的，web 是一般瀏覽器。讀完就把參數拿掉。 */
function takeMoved(): "app" | "web" | null {
  if (typeof window === "undefined") return null;
  const url = new URL(window.location.href);
  const moved = url.searchParams.get("moved");
  if (moved === null) return null;
  url.searchParams.delete("moved");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  return moved === "app" || moved === "web" ? moved : null;
}

const moved = takeMoved();
/** 從舊 app 過來的，教他重新安裝；沒有準備步驟的系統是 null，改走 MOVED_INSTALL。 */
export const MOVED_PLATFORM = moved === "app" ? installPlatform(navigator.userAgent, navigator.maxTouchPoints) : null;
/** 從舊網址過來、還沒裝過的，直接帶他選圖示安裝。 */
export const MOVED_INSTALL = moved !== null && !MOVED_PLATFORM;
