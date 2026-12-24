/** 去背的簡化標誌，給 app 裡的小圖示用；彩色圖示縮小後像貼上去的，深色模式還會露出一塊淺色底。 */
export default function BrandMark({ mascot, className }: { mascot: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {mascot ? (
        <>
          <path d="M5.7 19.4C3.8 19 3 17.9 3 16c0-1.4.3-2.3.3-4.2C3.3 6.9 7 3.7 12 3.7s8.7 3.2 8.7 8.1c0 1.9.3 2.8.3 4.2 0 1.9-.8 3-2.7 3.4"/>
          <path d="M6.2 13v2.4c0 3.2 2.5 5.2 5.8 5.2s5.8-2 5.8-5.2V13"/>
          <path d="M12 3.7c-.5-1-.2-1.9 1-2.3"/>
          <path d="M6.2 12.2c2.6-.5 4.2-1.9 4.9-3.9 1.3 2.1 3.5 3.5 6.7 3.9"/>
          <circle cx="9.4" cy="15.2" r="1.9"/>
          <circle cx="14.6" cy="15.2" r="1.9"/>
        </>
      ) : (
        <>
          <path d="M12 2.2 20.5 7.1v9.8L12 21.8 3.5 16.9V7.1Z"/>
          <g transform="rotate(40 12 12)"><path d="M9.4 12h5.2v2.6a2.6 2.6 0 0 1-5.2 0Z" fill="currentColor" fillOpacity=".35" stroke="none"/><rect x="9.4" y="6.8" width="5.2" height="10.4" rx="2.6"/><path d="M9.4 12h5.2"/></g>
        </>
      )}
    </svg>
  );
}
