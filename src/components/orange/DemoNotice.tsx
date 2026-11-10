import { Send } from "lucide-react";
import { ORANGE } from "@/lib/orange/config";

/** Shown when the app is opened outside Telegram: numbers are sample data. */
export function DemoNotice() {
  return (
    <a
      href={`https://t.me/${ORANGE.botUsername}`}
      className="glass-sage mb-4 flex items-center gap-3 rounded-2xl border border-border px-4 py-3 text-[14px]"
    >
      <Send className="h-5 w-5 shrink-0" />
      <span className="flex-1">
        <b>Preview mode.</b> Open @{ORANGE.botUsername} in Telegram to mine for real.
      </span>
    </a>
  );
}
