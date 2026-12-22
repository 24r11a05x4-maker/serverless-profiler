import { useEffect } from "react";

export function useAutoRefresh(callback: () => void, enabled: boolean, intervalMs = 3500): void {
  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(callback, intervalMs);
    return () => window.clearInterval(id);
  }, [callback, enabled, intervalMs]);
}
