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
  await dialog.getByRole("button", { name: "Sloped tin" }).click();
  await expect(dialog.getByRole("status")).toContainText("sloped tin");
  await dialog.getByRole("checkbox").uncheck();
  await expect(dialog.getByRole("status")).toContainText("roof hidden");
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Save image" }).click();
  expect((await download).suggestedFilename()).toMatch(/-3d\.png$/);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});
