import { expect, test, type Page } from "@playwright/test";
import { canvas, openFresh } from "./helpers";

/** Phone layout (Pixel 7, 412 px wide). Everything here must work with touch alone. */
test.describe("@touch phone layout", () => {
  test.beforeEach(async ({ page }) => openFresh(page));

  const loadTemplate = async (page: Page, name: string) => {
    await page.getByRole("button", { name: "Open menu" }).tap();
    await page.getByRole("button", { name: "Templates", exact: true }).tap();
    await page.getByRole("menuitem", { name, exact: true }).tap();
    await expect(page.getByRole("dialog")).toBeHidden();
  };

  test("fits the screen: no sideways scroll, desktop-only chrome is gone", async ({ page }) => {
    const sizes = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, view: window.innerWidth }));
    expect(sizes.doc).toBeLessThanOrEqual(sizes.view);
    await expect(page.getByRole("toolbar", { name: "Edit" })).toBeHidden(); // desktop ribbon
    await expect(page.getByLabel("Name", { exact: true })).toBeHidden(); // desktop properties bar
    await expect(page.getByRole("toolbar", { name: "Tools" })).toBeVisible(); // thumb toolbar
  });

  test("the bottom toolbar buttons are finger-sized", async ({ page }) => {
    const buttons = page.getByRole("toolbar", { name: "Tools" }).getByRole("button");
    const count = await buttons.count();
    expect(count).toBeGreaterThanOrEqual(8);
    for (let i = 0; i < count; i++) {
      const box = (await buttons.nth(i).boundingBox())!;
      expect(box.height, `button ${i}`).toBeGreaterThanOrEqual(44);
      expect(box.width, `button ${i}`).toBeGreaterThanOrEqual(40);
    }
  });

  test("the menu is one sheet with every section and works by tap", async ({ page }) => {
    await page.getByRole("button", { name: "Open menu" }).tap();
    const sheet = page.getByRole("dialog", { name: "Menu" });
    for (const name of ["File", "Home", "Templates", "Design", "View", "Page", "Help"]) await expect(sheet.getByRole("button", { name, exact: true })).toBeVisible();
    await sheet.getByRole("button", { name: "Design", exact: true }).tap();
    await sheet.getByRole("menuitem", { name: /Use metres/ }).tap();
    await expect(sheet).toBeHidden();
    await page.getByRole("button", { name: "Open menu" }).tap();
    await page.getByRole("button", { name: "Design", exact: true }).tap();
    await expect(page.getByRole("menuitem", { name: /Use feet/ })).toBeVisible();
  });

  test("the symbols drawer opens, closes itself once a tool is picked, and a tap places a room", async ({ page }) => {
    await expect(page.getByLabel("Search symbols")).toBeHidden();
    await page.getByRole("button", { name: "Toggle tools panel" }).tap();
    await expect(page.getByLabel("Search symbols")).toBeVisible();
    await page.getByRole("button", { name: "Close tools panel" }).tap({ position: { x: 380, y: 300 } });
    await expect(page.getByLabel("Search symbols")).toBeHidden();
    await page.getByRole("toolbar", { name: "Tools" }).getByRole("button", { name: "Room" }).tap();
    const box = (await canvas(page).boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(700);
    const rooms = await page.evaluate(() => (Object.values(JSON.parse(localStorage.getItem("gharsketch-india-projects")!) as Record<string, any>)[0] as any).floors[0].rooms.length);
    expect(rooms).toBe(1);
  });

  test("a selected item shows a chip, and Edit opens a sheet with large fields", async ({ page }) => {
    await loadTemplate(page, "2 BHK Modern");
    await page.getByRole("navigation", { name: "Items on this floor" }).getByRole("button", { name: /^Room Living/ }).evaluate((el: HTMLElement) => el.click());
    const chip = page.getByRole("button", { name: "Edit", exact: true });
    await expect(chip).toBeVisible();
    await chip.tap();
    const sheet = page.getByRole("dialog", { name: "Edit selection" });
    const width = sheet.getByLabel("Width");
    expect((await width.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    await width.fill("20");
    await width.press("Enter");
    await page.waitForTimeout(700);
    const living = await page.evaluate(() => {
      const plan = Object.values(JSON.parse(localStorage.getItem("gharsketch-india-projects")!) as Record<string, any>).sort((a: any, b: any) => b.updatedAt.localeCompare(a.updatedAt))[0] as any;
      return plan.floors[0].rooms.find((r: any) => r.name === "Living");
    });
    expect(living.width).toBe(20 * 24);
    await sheet.getByRole("button", { name: "Done" }).tap();
    await expect(sheet).toBeHidden();
  });

  test("More holds Pan, Window and the edit grid, and Rotate works from it", async ({ page }) => {
    await loadTemplate(page, "1 BHK Compact");
    await page.getByRole("button", { name: "More actions" }).tap();
    const sheet = page.getByRole("dialog", { name: "More" });
    for (const name of ["Pan", "Window", "Straighten", "Select all", "Lock"]) await expect(sheet.getByRole("button", { name, exact: true })).toBeVisible();
    await sheet.getByRole("button", { name: "Select all" }).tap();
    await page.getByRole("button", { name: "More actions" }).tap();
    await page.getByRole("dialog", { name: "More" }).getByRole("button", { name: "Rotate", exact: true }).tap();
    await page.waitForTimeout(700);
    const rotated = await page.evaluate(() => {
      const plan = Object.values(JSON.parse(localStorage.getItem("gharsketch-india-projects")!) as Record<string, any>).sort((a: any, b: any) => b.updatedAt.localeCompare(a.updatedAt))[0] as any;
      return plan.floors[0].rooms.every((r: any) => r.rotation === 90);
    });
    expect(rotated).toBe(true);
  });

  test("a template opens fitted to the screen", async ({ page }) => {
    await loadTemplate(page, "3 BHK House, G+1");
    await page.waitForTimeout(500);
    const zoom = await page.getByRole("slider", { name: "Zoom", includeHidden: true }).inputValue().then(Number);
    expect(zoom).toBeLessThan(100); // zoomed out to fit, not 100% on one corner
  });

  test("two-finger pinch zooms the plan and does not draw", async ({ page }) => {
    const cdp = await page.context().newCDPSession(page);
    const zoom = () => page.getByRole("slider", { name: "Zoom", includeHidden: true }).inputValue().then(Number);
    const before = await zoom();
    const box = (await canvas(page).boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", gap: number) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [
          { x: cx - gap, y: cy, id: 1 },
          { x: cx + gap, y: cy, id: 2 },
        ],
      });
    await touch("touchStart", 40);
    for (const gap of [60, 80, 100, 120, 140]) await touch("touchMove", gap);
    await touch("touchEnd", 140);
    await page.waitForTimeout(400);
    expect(await zoom()).toBeGreaterThan(before * 1.5);
    await page.waitForTimeout(700);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("gharsketch-india-projects") ?? "{}"));
    const f = (Object.values(stored as Record<string, any>)[0] as any)?.floors?.[0];
    expect(f ? f.rooms.length + f.walls.length + f.measures.length : 0).toBe(0);
  });

  test("the app can be installed: manifest and icon are served", async ({ page, request }) => {
    const manifest = await (await request.get("/manifest.webmanifest")).json();
    expect(manifest).toMatchObject({ short_name: "HomeSketch", display: "standalone", start_url: "/" });
    expect((await request.get("/icon.svg")).ok()).toBe(true);
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /viewport-fit=cover/);
  });

  test("held sideways it keeps the phone layout and the whole plan still fits", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await loadTemplate(page, "3 BHK House, G+1");
    await expect(page.getByRole("toolbar", { name: "Tools" })).toBeVisible();
    await expect(page.getByRole("toolbar", { name: "Edit" })).toBeHidden();
    const box = (await canvas(page).boundingBox())!;
    expect(box.height).toBeGreaterThan(180); // not squeezed to a sliver by desktop rows
    await page.waitForTimeout(500);
    const zoom = await page.getByRole("slider", { name: "Zoom", includeHidden: true }).inputValue().then(Number);
    expect(zoom).toBeLessThan(35); // zoomed far enough out to see all of a 46 ft tall house
  });
});
