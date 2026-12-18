import { create } from "zustand";

export type DialogId = "menu" | "more" | "edit" | "templates" | "plans" | "schedule" | "vastu" | "wiring" | "structure" | "3d" | "help";

interface UiState {
  dialog: DialogId | null;
  notice: string | null;
  /** Mobile only: whether the symbol and tool panel is open. */
  sidebarOpen: boolean;
  openDialog: (dialog: DialogId | null) => void;
  setNotice: (notice: string | null) => void;
  setSidebarOpen: (open: boolean) => void;
}

/** Interface chrome that is not part of the plan: open dialogs, banners, the mobile drawer. */
export const useUiStore = create<UiState>((set) => ({
  dialog: null,
  notice: null,
  sidebarOpen: false,
  openDialog: (dialog) => set({ dialog }),
  setNotice: (notice) => set({ notice }),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
}));
