/** app 裡的小標誌。原始版是彩色圖（.brand-mark），醫療姬版是單色線條；彩色的主畫面圖示縮小後會像貼上去的，不用在這裡。 */
export default function BrandMark({ mascot, className }: { mascot: boolean; className?: string }) {
  if (!mascot) return <span aria-hidden="true" className={`mark brand-mark ${className ?? ''}`} />;
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`mark ${className ?? ''}`}>
      <path d="M5.7 19.4C3.8 19 3 17.9 3 16c0-1.4.3-2.3.3-4.2C3.3 6.9 7 3.7 12 3.7s8.7 3.2 8.7 8.1c0 1.9.3 2.8.3 4.2 0 1.9-.8 3-2.7 3.4"/>
      <path d="M6.2 13v2.4c0 3.2 2.5 5.2 5.8 5.2s5.8-2 5.8-5.2V13"/>
      <path d="M12 3.7c-.5-1-.2-1.9 1-2.3"/>
      <path d="M6.2 12.2c2.6-.5 4.2-1.9 4.9-3.9 1.3 2.1 3.5 3.5 6.7 3.9"/>
      <circle cx="9.4" cy="15.2" r="1.9"/>
      <circle cx="14.6" cy="15.2" r="1.9"/>
    </svg>
  );
}
