// /neural demo — plumbing assertions (no model download: UI + error surfaces).
import { expect, test } from "@playwright/test"

test("neural demo renders controls and surfaces errors with causes", async ({ page }) => {
  await page.goto("/neural")
  await expect(page.getByRole("heading", { name: "Neural models demo" })).toBeVisible()
  // The select opens on its first option; the option list is the page's own,
  // so the assertion follows it instead of pinning an id.
  const firstModel = await page.locator("#model option").first().getAttribute("value")
  await expect(page.locator("#model")).toHaveValue(firstModel!)
  await expect(page.locator("#run")).toBeEnabled()
  // A model select with no valid selection yields a surfaced error instead of
  // an unhandled rejection (no model download).
  await page.evaluate(() => {
    ;(document.getElementById("model") as HTMLSelectElement).value = "nope-9.9"
  })
  await page.click("#run")
  await expect(page.locator("#output")).toContainText(/choose a model/, { timeout: 30_000 })
})

test("clear-cache reports state", async ({ page }) => {
  await page.goto("/neural")
  await page.click("#clear-cache")
  await expect(page.locator("#confidence")).toContainText(/cleared/i)
})
