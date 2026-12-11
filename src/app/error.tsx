"use client";

import { useEffect, useState } from "react";
import { reportError } from "@/lib/telemetry";
import { clearStoredProjects } from "@/lib/storage/persistence";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    reportError(error, "render");
  }, [error]);

  return (
    <div role="alert" className="flex h-screen flex-col items-center justify-center gap-4 bg-[#e8eaed] p-6 text-center text-slate-800">
      <h1 className="text-lg font-semibold">Something went wrong</h1>
      <p className="max-w-md text-sm text-slate-600">
        The planner hit an unexpected error. Your plan is saved in this browser. If reloading keeps failing, the saved data may be damaged:
        clearing it starts a blank plan.
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={reset} className="rounded bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-900">
          Try again
        </button>
        <button
          type="button"
          onClick={() => {
            if (!armed) {
              setArmed(true);
              return;
            }
            clearStoredProjects();
            reset();
            window.location.reload();
          }}
          className={`rounded border px-4 py-2 text-sm font-semibold ${armed ? "border-red-600 bg-red-600 text-white" : "border-slate-400"}`}
        >
          {armed ? "Click again: delete all saved plans" : "Clear saved plans"}
        </button>
      </div>
    </div>
  );
}
