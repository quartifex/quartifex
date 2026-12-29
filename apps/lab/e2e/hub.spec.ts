import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

/** The numbers the page states about itself, so adding a tool or a piece never breaks a test. */
async function stated(page: Page) {
  const lede = await page.getByText(/\d+ tools, \d+ code modules/).innerText();
  const [tools = 0, code = 0, kits = 0, pieces = 0] = (lede.match(/\d+/g) ?? []).map(Number);
  return { tools, code, kits, pieces, all: tools + code + kits + pieces };
}

const shelf = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const cards = (page: Page) => page.locator("#catalog ol > li");

test.describe("hub", () => {
  test("lists everything in the library, grouped by kind", async ({ page }) => {
    await page.goto("/");
    const count = await stated(page);
    expect(count.all).toBeGreaterThan(0);
    await expect(cards(page)).toHaveCount(count.all);
    await expect(shelf(page, "Tools").getByRole("listitem")).toHaveCount(count.tools);
    await expect(shelf(page, "Code").getByRole("listitem")).toHaveCount(count.code);
    await expect(shelf(page, "Design").getByRole("listitem")).toHaveCount(count.kits);
    for (const realm of ["Terra", "Caelum", "Anima", "Materia"]) {
      await expect(shelf(page, realm).getByRole("listitem").first()).toBeVisible();
    }
  });

  test("filters by kind, and searches", async ({ page }) => {
    await page.goto("/");
    const count = await stated(page);
    await page.getByRole("radio", { name: "Tools" }).check();
    await expect(cards(page)).toHaveCount(count.tools);
    await expect(shelf(page, "Code")).toHaveCount(0);
    await page.getByRole("radio", { name: "All" }).check();
    await expect(cards(page)).toHaveCount(count.all);

    await page.goto("/?q=eremos");
    await expect(page.getByText("1 in the library match “eremos”.")).toBeVisible();
    await expect(cards(page)).toHaveCount(1);
    // Nothing matches; the page must say so rather than show a blank.
    await page.goto("/?q=no-such-thing");
    await expect(page.getByText("0 in the library match “no-such-thing”.")).toBeVisible();
    await expect(cards(page)).toHaveCount(0);
  });

  test("every card leads to a page that opens", async ({ page, request }) => {
    await page.goto("/");
    const { all } = await stated(page);
    const hrefs = await cards(page)
      .locator("a")
      .evaluateAll((links) => links.map((a) => a.getAttribute("href") ?? ""));
    expect(hrefs).toHaveLength(all);
    for (const href of new Set(hrefs.map((h) => h.split("#")[0] ?? ""))) {
      expect((await request.get(href)).status(), href).toBe(200);
    }
  });

  test("item pages name the package, and say when it is not built", async ({ page }) => {
    await page.goto("/plumb");
    await expect(page.getByRole("heading", { level: 1, name: "plumb" })).toBeVisible();
    await expect(page.getByText("pnpm add @quartifex/plumb")).toBeVisible();
    await page.goto("/bespoke");
    await expect(page.getByText("Not built yet.")).toBeVisible();
  });

  test("is operable by keyboard", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Quartifex Lab, home" }).first()).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("searchbox", { name: "Search the Lab" })).toBeFocused();
  });

  test.fixme("defaults to light without a saved choice or an OS preference, and follows a dark OS", async ({
    page,
  }) => {
    const background = () =>
      page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    await page.goto("/");
    // Chrome reports "no preference" as the machine's own setting, so the fallback is read
    // from the stylesheet: the base :root rule (outside any media query) is the light palette.
    const base = await page.evaluate(() => {
      for (const sheet of Array.from(document.styleSheets)) {
        let rules: CSSRuleList;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        for (const rule of Array.from(rules)) {
          if (rule instanceof CSSStyleRule && rule.selectorText === ":root") {
            const bg = rule.style.getPropertyValue("--qx-bg").trim();
            if (bg) return bg;
          }
        }
      }
      return null;
    });
    expect(base).toBe("#f4f2ee");
    await page.emulateMedia({ colorScheme: "light" });
    await expect.poll(background).toBe("rgb(244, 242, 238)");
    await expect(page.getByRole("button", { name: "Light theme" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(background).toBe("rgb(5, 5, 5)");
  });

  test.fixme("switches theme and remembers it", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    const html = page.locator("html");
    await page.getByRole("button", { name: "Light theme" }).click();
    await expect(html).toHaveAttribute("data-theme", "light");
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(page.getByRole("button", { name: "Light theme" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  test("honours reduced motion: no loop plays, even under the pointer", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await shelf(page, "Terra").getByRole("listitem").first().hover();
    await page.waitForTimeout(500);
    const playing = await page
      .locator("#catalog video")
      .evaluateAll((videos) => videos.filter((v) => !(v as HTMLVideoElement).paused).length);
    expect(playing).toBe(0);
  });

  test("unknown items are a 404, and Lab seeds live only under /lab", async ({ page }) => {
    expect((await page.goto("/not-a-real-item"))?.status()).toBe(404);
    expect((await page.goto("/frameguide"))?.status()).toBe(404);
    expect((await page.goto("/lab/plumb"))?.status()).toBe(404);
  });

  test("a built site is linked only once the catalog says it is live", async ({ page }) => {
    const anyframe = (
      JSON.parse(
        readFileSync(new URL("../../../catalog/catalog.json", import.meta.url), "utf8"),
      ) as Array<{ name: string; live?: boolean }>
    ).find((e) => e.name === "anyframe");
    await page.goto("/anyframe");
    const link = page.getByRole("link", { name: "anyframe.quartifex.com" });
    if (anyframe?.live) {
      await expect(link).toHaveAttribute("href", "https://anyframe.quartifex.com");
    } else {
      await expect(
        page.getByText("anyframe.quartifex.com (built, not deployed yet)"),
      ).toBeVisible();
      await expect(link).toHaveCount(0);
    }
  });
});
