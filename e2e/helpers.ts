import { expect, type Locator, type Page } from "@playwright/test";

export async function openFresh(page: Page) {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("#canvas-host canvas").first()).toBeVisible();
}

export const canvas = (page: Page): Locator => page.locator("#canvas-host");

/** Plans as saved by autosave, newest first. */
export async function savedPlans(page: Page) {
  await page.waitForTimeout(700); // autosave debounce
  return page.evaluate(() =>
    Object.values(JSON.parse(localStorage.getItem("gharsketch-india-projects") ?? "{}") as Record<string, any>).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    ),
  );
}

export async function activeFloor(page: Page) {
  const [plan] = await savedPlans(page);
  return plan.floors.find((f: any) => f.id === plan.activeFloorId);
}

export const menu = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
export const item = (page: Page, name: string) => page.getByRole("menuitem", { name });
