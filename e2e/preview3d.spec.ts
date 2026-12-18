import { expect, test } from "@playwright/test";
import { openFresh } from "./helpers";

test("3D preview opens, switches roof, saves an image and closes with Esc", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openFresh(page);
  await page.getByRole("button", { name: "Templates", exact: true }).click();
  await page.getByRole("menuitem", { name: /2 BHK/ }).first().click();

  await page.getByRole("button", { name: "3D", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "3D preview" });
  await expect(dialog.locator("canvas")).toBeVisible();
  await expect(dialog.getByRole("status")).toContainText("flat");
  await dialog.getByRole("button", { name: "Sloped roof", exact: true }).click();
  await expect(dialog.getByRole("status")).toContainText("sloped tin");
  await dialog.getByRole("checkbox", { name: /Show roof/ }).uncheck();
  await expect(dialog.getByRole("status")).toContainText("roof hidden");
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Save image" }).click();
  expect((await download).suggestedFilename()).toMatch(/-3d\.png$/);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});

test("structure check lists columns and beams, and the plan overlay toggles", async ({ page }) => {
  await openFresh(page);
  await page.getByRole("button", { name: "Templates", exact: true }).click();
  await page.getByRole("menuitem", { name: /3 BHK House, G\+1/ }).first().click();
  await page.getByRole("button", { name: "View", exact: true }).click();
  await page.getByRole("menuitem", { name: /Structure check/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Indicative only")).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Columns" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: /Beams/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "View", exact: true }).click();
  await page.getByRole("menuitem", { name: /Structure \(columns, beams\)/ }).click();
  await page.getByRole("button", { name: "View", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: /✓ Structure \(columns, beams\)/ })).toBeVisible();
});
