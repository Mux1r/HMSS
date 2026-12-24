import type { ReactNode } from "react";
import { cn } from "../lib/utils";

interface Option<T extends string> {
  value: T;
  label: string;
  content: ReactNode;
  activeClass?: string;
}

interface Props<T extends string> {
  label: string;
  options: [Option<T>, Option<T>];
  value: T;
  dark: boolean;
  className?: string;
  onChange: (value: T) => void;
}

/** 設定裡的二選一切換鈕：滑塊停在選中的那一邊。 */
export default function Segment<T extends string>({ label, options, value, dark, className, onChange }: Props<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("relative h-8 p-1 rounded-full flex items-center gap-1 border", dark ? "bg-white/5 border-white/10" : "bg-slate-100 border-slate-200", className)}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-1 bottom-1 left-1 w-[calc(50%-6px)] rounded-full border shadow-sm transition-transform duration-300",
          dark ? "bg-zinc-800 border-white/10" : "bg-white border-slate-200",
        )}
        style={{ transform: value === options[1].value ? "translateX(calc(100% + 4px))" : "none" }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          aria-label={o.label}
          aria-pressed={value === o.value}
          className={cn(
            "relative flex-1 h-full rounded-full flex items-center justify-center text-xs font-bold transition-colors",
            value === o.value ? o.activeClass || (dark ? "text-white" : "text-slate-800") : "text-zinc-500 hover:text-zinc-400",
          )}
        >
          {o.content}
        </button>
      ))}
    </div>
  );
}
