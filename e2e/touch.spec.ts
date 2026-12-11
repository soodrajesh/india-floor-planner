import { expect, test } from "@playwright/test";
import { canvas, openFresh } from "./helpers";

test.describe("@touch phone layout", () => {
  test.beforeEach(async ({ page }) => openFresh(page));

  test("tools panel is a drawer and the canvas fills the screen", async ({ page }) => {
    await expect(page.getByRole("button", { name: "Toggle tools panel" })).toBeVisible();
    await expect(page.getByLabel("Search symbols")).toBeHidden();
    await page.getByRole("button", { name: "Toggle tools panel" }).click();
    await expect(page.getByLabel("Search symbols")).toBeVisible();
    await page.getByRole("button", { name: "Close tools panel" }).click({ position: { x: 360, y: 300 } });
    await expect(page.getByLabel("Search symbols")).toBeHidden();
    const box = (await canvas(page).boundingBox())!;
    expect(box.width).toBeGreaterThan(350);
  });

  test("a tap with the Room tool places a room", async ({ page }) => {
    await page.getByRole("button", { name: "Toggle tools panel" }).click();
    await page.getByRole("button", { name: "Room", exact: true }).click();
    await expect(page.getByLabel("Search symbols")).toBeHidden(); // drawer closed itself
    const box = (await canvas(page).boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(700);
    const rooms = await page.evaluate(() => {
      const plan = Object.values(JSON.parse(localStorage.getItem("gharsketch-india-projects")!) as Record<string, any>)[0];
      return plan.floors[0].rooms.length;
    });
    expect(rooms).toBe(1);
  });

  test("two-finger pinch zooms the plan and does not draw", async ({ page }) => {
    const cdp = await page.context().newCDPSession(page);
    const zoom = () => page.getByRole("slider", { name: "Zoom" }).inputValue().then(Number);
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
    const plan = Object.values(stored as Record<string, any>)[0];
    // no saved edit at all, or one with nothing drawn
    const f = plan?.floors?.[0];
    expect(f ? f.rooms.length + f.walls.length + f.measures.length : 0).toBe(0);
  });
});
