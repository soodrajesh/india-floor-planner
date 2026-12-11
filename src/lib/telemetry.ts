/**
 * Error reporting hook. Set NEXT_PUBLIC_ERROR_ENDPOINT to an HTTPS URL and uncaught errors are POSTed there
 * as JSON (message, stack, page, time) via sendBeacon. Nothing is sent when it is unset, and plan contents are never included.
 */
const ENDPOINT = process.env.NEXT_PUBLIC_ERROR_ENDPOINT;

export function reportError(error: unknown, context = "app"): void {
  const err = error instanceof Error ? error : new Error(String(error));
  console.error(`[${context}]`, err);
  if (!ENDPOINT || typeof navigator === "undefined") return;
  const body = JSON.stringify({
    context,
    message: err.message.slice(0, 500),
    stack: (err.stack ?? "").slice(0, 4000),
    page: location.pathname,
    time: new Date().toISOString(),
  });
  try {
    navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "application/json" }));
  } catch {
    // reporting must never throw
  }
}

/** Report errors that escape React: scripts, event handlers, rejected promises. */
export function installGlobalErrorReporting(): () => void {
  const onError = (e: ErrorEvent) => reportError(e.error ?? e.message, "window");
  const onRejection = (e: PromiseRejectionEvent) => reportError(e.reason, "promise");
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
