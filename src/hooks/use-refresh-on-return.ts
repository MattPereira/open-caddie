import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

export function useRefreshOnReturn() {
  const router = useRouter();
  const stopWaiting = useRef<() => void>(undefined);

  useEffect(() => () => stopWaiting.current?.(), []);

  return useCallback(() => {
    stopWaiting.current?.();
    const stop = () => {
      document.removeEventListener("visibilitychange", refreshOnceVisible);
      window.removeEventListener("focus", refreshOnceVisible);
      stopWaiting.current = undefined;
    };
    function refreshOnceVisible() {
      if (document.visibilityState !== "visible") return;
      stop();
      router.refresh();
    }
    document.addEventListener("visibilitychange", refreshOnceVisible);
    window.addEventListener("focus", refreshOnceVisible);
    stopWaiting.current = stop;
  }, [router]);
}
