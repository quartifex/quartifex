import { expect, test } from "@playwright/test";

// The seeds gallery that lived at /lab is now the library on the home page; seeds keep their pages.

test.describe("Lab gallery", () => {
  test("the old address opens the library, without the headline above it", async ({ page }) => {
    await page.goto("/lab");
    await expect(page).toHaveURL(/\/\?kind=lib$/);
    await expect(page.getByRole("heading", { level: 1, name: "Library" })).toBeVisible();
  });

  test("a piece opens from the keyboard", async ({ page }) => {
    await page.goto("/lab");
    const link = page.getByRole("region", { name: "Terra" }).getByRole("link").first();
    const href = (await link.getAttribute("href")) ?? "";
    expect(href).toMatch(/^\/pieces\//);
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`${href}$`));
  });

  test("seed pages lead back to the gallery", async ({ page }) => {
    await page.goto("/lab/frameguide");
    await expect(page.getByRole("link", { name: "Lab", exact: true }).first()).toHaveAttribute(
      "href",
      "/lab",
    );
  });
});
