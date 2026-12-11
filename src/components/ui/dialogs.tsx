"use client";

import { create } from "zustand";
import { Modal } from "./Modal";

type Request =
  | { kind: "confirm"; title: string; message: string; confirmLabel: string; danger: boolean; resolve: (v: boolean) => void }
  | { kind: "prompt"; title: string; message: string; defaultValue: string; resolve: (v: string | null) => void };

const useDialogs = create<{ current: Request | null }>(() => ({ current: null }));

/** Ask before a destructive step. Resolves false on Cancel, Esc or a click outside. */
export function confirmDialog(message: string, options: { title?: string; confirmLabel?: string; danger?: boolean } = {}): Promise<boolean> {
  return new Promise((resolve) =>
    useDialogs.setState({
      current: { kind: "confirm", title: options.title ?? "Please confirm", message, confirmLabel: options.confirmLabel ?? "Continue", danger: options.danger ?? false, resolve },
    }),
  );
}

/** Ask for one line of text. Resolves null on cancel. */
export function promptDialog(message: string, defaultValue = "", title = "Enter a value"): Promise<string | null> {
  return new Promise((resolve) => useDialogs.setState({ current: { kind: "prompt", title, message, defaultValue, resolve } }));
}

/** Mount once near the root. */
export function DialogHost() {
  const current = useDialogs((s) => s.current);
  if (!current) return null;
  const close = (value: boolean | string | null) => {
    useDialogs.setState({ current: null });
    if (current.kind === "confirm") current.resolve(value === true);
    else current.resolve(typeof value === "string" ? value : null);
  };

  if (current.kind === "confirm") {
    return (
      <Modal title={current.title} onClose={() => close(false)}>
        <p>{current.message}</p>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={() => close(false)} className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50">
            Cancel
          </button>
          <button
            type="button"
            data-autofocus
            onClick={() => close(true)}
            className={`rounded px-3 py-1.5 text-sm font-semibold ${current.danger ? "bg-red-600 text-white hover:bg-red-700" : "bg-amber-400 text-slate-900 hover:bg-amber-300"}`}
          >
            {current.confirmLabel}
          </button>
        </div>
      </Modal>
    );
  }
  return (
    <Modal title={current.title} onClose={() => close(null)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          close(String(new FormData(e.currentTarget).get("value") ?? ""));
        }}
      >
        <label className="block">
          <span className="mb-2 block">{current.message}</span>
          <input name="value" data-autofocus defaultValue={current.defaultValue} className="w-full rounded border border-slate-300 px-2 py-1.5" />
        </label>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={() => close(null)} className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50">
            Cancel
          </button>
          <button type="submit" className="rounded bg-amber-400 px-3 py-1.5 text-sm font-semibold text-slate-900 hover:bg-amber-300">
            OK
          </button>
        </div>
      </form>
    </Modal>
  );
}
