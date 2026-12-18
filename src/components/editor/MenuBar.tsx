"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useMenus, type Menu, type MenuBarActions } from "@/components/editor/menus";
import { Modal } from "@/components/ui/Modal";

export type { MenuBarActions } from "@/components/editor/menus";

/** Desktop: a row of dropdowns. */
export function MenuBar({ actions }: { actions: MenuBarActions }) {
  const menus = useMenus(actions);
  const [open, setOpen] = useState<string | null>(null);
  /** Where the open dropdown sits. Fixed positioning keeps it from being clipped by the scrolling header. */
  const [anchor, setAnchor] = useState<{ left: number; top: number } | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    const onDown = (e: PointerEvent) => {
      if (!barRef.current?.contains(e.target as Node)) setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div ref={barRef} className="hidden items-center gap-0.5 desk:flex">
      {menus.map((menu) => (
        <div key={menu.label}>
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={open === menu.label}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              setAnchor({ left: Math.max(4, Math.min(rect.left, window.innerWidth - 204)), top: rect.bottom + 4 });
              setOpen(open === menu.label ? null : menu.label);
            }}
            className={`rounded px-2 py-1 ${open === menu.label ? "bg-slate-200 text-slate-900" : "text-slate-700 hover:bg-slate-100"}`}
          >
            {menu.label}
          </button>
          {open === menu.label && anchor && (
            <div
              role="menu"
              style={{ left: anchor.left, top: anchor.top }}
              className="fixed z-50 max-h-[70vh] min-w-48 overflow-y-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg"
            >
              {menu.items.map((item) =>
                "heading" in item ? (
                  <div key={item.heading} role="presentation" className="mt-1 border-t border-slate-100 px-3 pb-0.5 pt-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                    {item.heading}
                  </div>
                ) : (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    disabled={item.disabled}
                    className="block w-full px-3 py-1.5 text-left hover:bg-amber-50 disabled:text-slate-600 disabled:hover:bg-transparent"
                    onClick={() => {
                      item.action();
                      setOpen(null);
                    }}
                  >
                    {item.label}
                  </button>
                ),
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** Phone: every menu in one sheet, as sections you tap open. Items are big enough for a thumb. */
export function MobileMenuSheet({ actions, onClose }: { actions: MenuBarActions; onClose: () => void }) {
  const menus: Menu[] = useMenus(actions);
  const [open, setOpen] = useState<string | null>("File");
  return (
    <Modal title="Menu" onClose={onClose}>
      <ul className="-mx-4 -my-3 divide-y divide-slate-100">
        {menus.map((menu) => (
          <li key={menu.label}>
            <button
              type="button"
              aria-expanded={open === menu.label}
              onClick={() => setOpen(open === menu.label ? null : menu.label)}
              className="flex min-h-12 w-full items-center justify-between px-4 text-left text-base font-semibold"
            >
              {menu.label}
              <ChevronDown className={`h-5 w-5 transition-transform ${open === menu.label ? "rotate-180" : ""}`} aria-hidden />
            </button>
            {open === menu.label && (
              <div role="menu" className="bg-slate-50 pb-1">
                {menu.items.map((item) =>
                  "heading" in item ? (
                    <div key={item.heading} role="presentation" className="px-6 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-slate-600">
                      {item.heading}
                    </div>
                  ) : (
                    <button
                      key={item.label}
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      className="flex min-h-11 w-full items-center px-6 text-left text-sm disabled:text-slate-600"
                      onClick={() => {
                        onClose();
                        item.action();
                      }}
                    >
                      {item.label}
                    </button>
                  ),
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
