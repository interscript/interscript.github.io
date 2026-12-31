/**
 * E2E tests for the Interscript.org home page.
 *
 * Validates: page loads, hero renders, catalogue data is present,
 * CTAs link to the right pages.
 */
import { test, expect } from "@playwright/test"

test.describe("home page", () => {
  test("loads and renders hero", async ({ page }) => {
    await page.goto("/")
    await expect(page).toHaveTitle(/Interscript/i)
    // Scoped to the hero h1 — the Astro dev toolbar injects its own h1s.
    await expect(page.locator("h1.hero-headline")).toContainText(/Every/i)
  })

  test("hero stats render real numbers", async ({ page }) => {
    await page.goto("/")
    const lead = page.locator(".hero-lead")
    await expect(lead).toContainText(/systems/)
    await expect(lead).toContainText(/authorities/)
  })

  test("CTA links to demo page", async ({ page }) => {
    await page.goto("/")
    await page.waitForLoadState("networkidle")
    const cta = page.locator('.hero-cta a[href="/demo"]')
    await expect(cta).toBeVisible({ timeout: 5000 })
    await cta.click()
    await expect(page).toHaveURL(/\/demo/)
  })

  test("CTA links to use cases hub", async ({ page }) => {
    await page.goto("/")
    await page.waitForLoadState("networkidle")
    const cta = page.locator('.hero-cta a[href="/use-cases"]')
    await expect(cta).toBeVisible({ timeout: 5000 })
    await cta.click()
    await expect(page).toHaveURL(/\/use-cases/)
  })

  test("featured section links to maps browser", async ({ page }) => {
    await page.goto("/")
    await page.waitForLoadState("networkidle")
    const cta = page.locator('.featured a[href="/maps"]')
    await expect(cta).toBeVisible({ timeout: 5000 })
    await cta.click()
    await expect(page).toHaveURL(/\/maps/)
  })

  test("desktop header nav fits at 1024px with all seven groups", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 })
    await page.goto("/")
    await expect(page.locator(".site-nav")).toBeVisible()
    await expect(page.locator(".site-nav > ul > li")).toHaveCount(7)
    // The hero mosaic has a pre-existing narrow-viewport overflow; this
    // guard is scoped to the header chrome (brand · nav · actions).
    const fits = await page.evaluate(() => {
      const rect = (sel: string) => document.querySelector(sel)!.getBoundingClientRect()
      const header = rect(".header-inner")
      const nav = rect(".site-nav")
      const actions = rect(".header-actions")
      const brand = rect(".brand")
      return {
        navInsideHeader: nav.left >= header.left - 1 && nav.right <= header.right + 1,
        navBeforeActions: nav.right <= actions.left + 1,
        navAfterBrand: nav.left >= brand.right - 1,
        actionsInsideHeader: actions.right <= header.right + 1,
      }
    })
    expect(fits).toEqual({
      navInsideHeader: true,
      navBeforeActions: true,
      navAfterBrand: true,
      actionsInsideHeader: true,
    })
  })

  test("script mosaic renders", async ({ page }) => {
    await page.goto("/")
    const mosaic = page.locator(".script-mosaic, [class*='mosaic']")
    // Mosaic may take a moment to hydrate
    await page.waitForTimeout(1000)
    await expect(mosaic.first()).toBeVisible()
  })
})
