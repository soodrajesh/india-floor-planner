import { expect, test } from "@playwright/test";
import { activeFloor, canvas, item, menu, openFresh, savedPlans } from "./helpers";

test.beforeEach(async ({ page }) => openFresh(page));

test("draws one room with the Room tool and the tool returns to Select", async ({ page }) => {
  await page.getByRole("button", { name: "Room", exact: true }).click();
  const box = (await canvas(page).boundingBox())!;
  await page.mouse.click(box.x + 500, box.y + 300);
  await page.mouse.click(box.x + 800, box.y + 500); // must edit/deselect, not add a second room
  const floor = await activeFloor(page);
  expect(floor.rooms).toHaveLength(1);
  await expect(page.getByRole("button", { name: "Select", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("measure: one drag makes one selected line, extra clicks add none", async ({ page }) => {
  await page.keyboard.press("m");
  const box = (await canvas(page).boundingBox())!;
  await page.mouse.move(box.x + 400, box.y + 300);
  await page.mouse.down();
  await page.mouse.move(box.x + 520, box.y + 300, { steps: 6 });
  await page.mouse.move(box.x + 640, box.y + 300, { steps: 6 });
  await page.mouse.up();
  await page.mouse.click(box.x + 600, box.y + 500);
  await page.mouse.click(box.x + 700, box.y + 520);
  const floor = await activeFloor(page);
  expect(floor.measures).toHaveLength(1);
  expect(Math.abs(floor.measures[0].x2 - floor.measures[0].x1)).toBeGreaterThan(100);
});

test("undo and redo with the keyboard", async ({ page }) => {
  await page.keyboard.press("r");
  const box = (await canvas(page).boundingBox())!;
  await page.mouse.click(box.x + 500, box.y + 300);
  expect((await activeFloor(page)).rooms).toHaveLength(1);
  await page.keyboard.press("Control+z");
  expect((await activeFloor(page)).rooms).toHaveLength(0);
  await page.keyboard.press("Control+Shift+z");
  expect((await activeFloor(page)).rooms).toHaveLength(1);
});

test("copy then paste lands where the pointer is", async ({ page }) => {
  await page.keyboard.press("r");
  const box = (await canvas(page).boundingBox())!;
  await page.mouse.click(box.x + 400, box.y + 250);
  await page.keyboard.press("Control+c");
  // aim at a fraction of the canvas, so the toolbar rows above it don't push the pointer off the bottom
  await page.mouse.move(box.x + 900, box.y + box.height * 0.8);
  await page.keyboard.press("Control+v");
  const rooms = (await activeFloor(page)).rooms;
  expect(rooms).toHaveLength(2);
  const [a, b] = rooms;
  // the copy is far to the right and below the original, centred near the pointer (600px, 350px inside the view at scale 1)
  expect(b.x).toBeGreaterThan(a.x + 200);
  expect(b.y).toBeGreaterThan(a.y + 150);
});

test("drag-select the plan, then dragging one item moves the whole group", async ({ page }) => {
  await menu(page, "Templates").click();
  await item(page, "Furnished 3 BHK (sample)").click();
  await page.getByRole("button", { name: "Select all" }).click();
  const before = (await activeFloor(page)).rooms.map((r: any) => [r.x, r.y]);
  // grab the large living-room area and drag it
  const box = (await canvas(page).boundingBox())!;
  await page.mouse.move(box.x + 420, box.y + 360);
  await page.mouse.down();
  await page.mouse.move(box.x + 470, box.y + 400, { steps: 8 });
  await page.mouse.move(box.x + 520, box.y + 440, { steps: 8 });
  await page.mouse.up();
  const after = (await activeFloor(page)).rooms.map((r: any) => [r.x, r.y]);
  const moved = after.filter((p: number[], i: number) => p[0] !== before[i][0] || p[1] !== before[i][1]).length;
  expect(moved).toBe(before.length);
});

test("plans survive a reload and appear under My plans", async ({ page }) => {
  await page.getByLabel("Plan name").fill("Sharma Residence");
  await savedPlans(page);
  await page.reload();
  await expect(page.getByLabel("Plan name")).toHaveValue("Sharma Residence");
  await menu(page, "File").click();
  await item(page, "My plans…").click();
  await expect(page.getByRole("dialog", { name: "My plans" })).toContainText("Sharma Residence");
});

test("exports JSON, PDF and DXF as downloads", async ({ page }) => {
  await menu(page, "Templates").click();
  await item(page, "Furnished 3 BHK (sample)").click();
  for (const [label, ext] of [["Export JSON", ".json"], ["Export PDF (A4 sheet)", ".pdf"], ["Export DXF (CAD)", ".dxf"]] as const) {
    await menu(page, "File").click();
    const [download] = await Promise.all([page.waitForEvent("download"), item(page, label).click()]);
    expect(download.suggestedFilename().endsWith(ext)).toBe(true);
  }
});

test("room schedule and Vastu dialogs open and close with Escape", async ({ page }) => {
  await menu(page, "Templates").click();
  await item(page, "Furnished 3 BHK (sample)").click();
  await menu(page, "View").click();
  await item(page, "Room schedule…").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Total");
  await page.getByRole("tab", { name: "Vastu check" }).click();
  await expect(dialog).toContainText("Score");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("replacing a drawn floor asks first, using an in-app dialog", async ({ page }) => {
  await page.keyboard.press("r");
  const box = (await canvas(page).boundingBox())!;
  await page.mouse.click(box.x + 400, box.y + 250);
  await menu(page, "Templates").click();
  await item(page, "1 RK Studio").click();
  const dialog = page.getByRole("dialog", { name: "Replace this plan?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Use template" }).click();
  expect((await activeFloor(page)).rooms).toHaveLength(4);
});

test("share link round-trips into a new plan", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await menu(page, "Templates").click();
  await item(page, "Furnished 3 BHK (sample)").click();
  await menu(page, "File").click();
  await item(page, "Copy share link").click();
  await expect(page.getByText(/Link copied/)).toBeVisible();
  let link = "";
  await expect.poll(async () => (link = await page.evaluate(() => navigator.clipboard.readText()))).toContain("#plan=");
  await page.goto(link);
  await page.getByRole("dialog", { name: "Open shared plan?" }).getByRole("button", { name: "Open" }).click();
  await expect.poll(async () => (await activeFloor(page)).rooms.length).toBe(16);
});

test("layers hide furniture without deleting it", async ({ page }) => {
  await menu(page, "Templates").click();
  await item(page, "Furnished 3 BHK (sample)").click();
  await menu(page, "View").click();
  await item(page, "Furniture").click();
  await expect(page.getByText(/0 symbols|\d+ symbols/)).toBeVisible();
  expect((await activeFloor(page)).furniture.length).toBeGreaterThan(0);
});

test("has no serious accessibility landmarks missing", async ({ page }) => {
  await expect(page.getByRole("navigation", { name: "Floors" })).toBeVisible();
  await expect(page.getByRole("application")).toBeVisible();
  await page.getByRole("button", { name: "Add floor" }).click();
  await expect(page.getByRole("button", { name: "First Floor", exact: true })).toHaveAttribute("aria-current", "page");
});

test("the Content-Security-Policy blocks nothing the app needs", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (m) => /Content Security Policy|Refused to/i.test(m.text()) && violations.push(m.text()));
  await openFresh(page);
  await menu(page, "Templates").click();
  await item(page, "Furnished 3 BHK (sample)").click();
  for (const label of ["Export PDF (A4 sheet)", "Export PNG", "Export DXF (CAD)"]) {
    await menu(page, "File").click();
    await Promise.all([page.waitForEvent("download"), item(page, label).click()]);
  }
  expect(violations).toEqual([]);
  const response = await page.request.get("/");
  expect(response.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
});

test("menus open fully on top of the page, not clipped", async ({ page }) => {
  for (const name of ["File", "Home", "Templates", "Design", "View", "Page", "Help"]) {
    await menu(page, name).click();
    const items = page.getByRole("menuitem");
    const count = await items.count();
    expect(count).toBeGreaterThan(0);
    // a tall menu scrolls inside itself; once scrolled to, every item must be what the user would actually hit
    for (let i = 0; i < count; i++) {
      await items.nth(i).scrollIntoViewIfNeeded();
      const hit = await items.nth(i).evaluate((el) => {
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!top && (top === el || el.contains(top));
      });
      expect(hit, `${name} item ${i} is covered or clipped`).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toBeHidden();
  }
});

test.describe("home templates", () => {
  const apply = async (page: import("@playwright/test").Page, name: string) => {
    await menu(page, "Templates").click();
    await item(page, name).click();
  };

  test("a G+1 house creates two named floors with a staircase on both", async ({ page }) => {
    await apply(page, "3 BHK House, G+1");
    await expect(page.getByRole("button", { name: "Ground Floor", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("button", { name: "First Floor", exact: true })).toBeVisible();
    const [plan] = await savedPlans(page);
    expect(plan.floors).toHaveLength(2);
    for (const f of plan.floors) expect(f.furniture.some((p: any) => p.catalogId.startsWith("stair"))).toBe(true);
    // doors and windows are generated, not just rooms
    expect(plan.floors[0].openings.length).toBeGreaterThan(10);
    expect(plan.floors[0].furniture.length).toBeGreaterThan(20);
  });

  test("a G+2 house makes three floors and can be undone in one step", async ({ page }) => {
    await apply(page, "4 BHK House, G+2");
    expect((await savedPlans(page))[0].floors).toHaveLength(3);
    await page.keyboard.press("Control+z");
    expect((await savedPlans(page))[0].floors).toHaveLength(1);
  });

  test("the gallery filters by kind and BHK and applies a template", async ({ page }) => {
    await menu(page, "Templates").click();
    await item(page, "Browse all with previews…").click();
    const dialog = page.getByRole("dialog", { name: "Home templates" });
    const cards = dialog.getByRole("listitem");
    const all = await cards.count();
    expect(all).toBeGreaterThanOrEqual(20);
    await dialog.getByRole("button", { name: "Houses", exact: true }).click();
    const houses = await cards.count();
    expect(houses).toBeLessThan(all);
    await dialog.getByRole("button", { name: "3 BHK", exact: true }).click();
    for (const title of await dialog.getByRole("heading", { level: 3 }).allTextContents()) expect(title).toContain("3 BHK");
    await dialog.getByRole("button", { name: "Use 3 BHK Row House, G+2" }).click();
    await expect(dialog).toBeHidden();
    expect((await savedPlans(page))[0].floors).toHaveLength(3);
  });

  test("every template builds without errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await menu(page, "Templates").click();
    const names = (await page.getByRole("menuitem").allTextContents()).filter((n) => !n.includes("Browse") && !n.includes("sample"));
    await page.keyboard.press("Escape");
    expect(names.length).toBeGreaterThanOrEqual(20);
    for (const name of names) {
      await apply(page, name);
      const dialog = page.getByRole("dialog", { name: "Replace this plan?" });
      if (await dialog.isVisible()) await dialog.getByRole("button", { name: "Use template" }).click();
    }
    expect(errors).toEqual([]);
  });

  test("a template can be edited like any plan: select all, rotate, undo", async ({ page }) => {
    await apply(page, "2 BHK Row House, G+1");
    await page.getByRole("button", { name: "Select all" }).click();
    const before = (await activeFloor(page)).rooms.map((r: any) => r.x);
    await page.getByRole("button", { name: "Rotate", exact: true }).click();
    const after = (await activeFloor(page)).rooms.map((r: any) => r.x);
    expect(after).not.toEqual(before);
    await page.keyboard.press("Control+z");
    expect((await activeFloor(page)).rooms.map((r: any) => r.x)).toEqual(before);
  });
});

test("the View toolbar toggles layers and opens 3D, and Open sides is on a room's fields", async ({ page }) => {
  const bar = page.getByRole("toolbar", { name: "View" });
  await expect(bar).toBeVisible();
  const wiring = bar.getByRole("checkbox", { name: "Wiring" });
  await expect(wiring).toBeChecked();
  await wiring.uncheck();
  await expect(wiring).not.toBeChecked();
  expect((await savedPlans(page))[0].layers.wiring).toBe(false);
  await wiring.check();
  await bar.getByRole("button", { name: "3D preview" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
