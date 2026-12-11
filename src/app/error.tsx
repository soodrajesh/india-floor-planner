"use client";

import { useEffect } from "react";
import { clearStoredProjects } from "@/lib/storage/persistence";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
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
            if (window.confirm("Delete all plans saved in this browser? Export first if you need them.")) {
              clearStoredProjects();
              reset();
              window.location.reload();
            }
          }}
          className="rounded border border-slate-400 px-4 py-2 text-sm font-semibold"
        >
          Clear saved plans
        </button>
      </div>
    </div>
  );
}
