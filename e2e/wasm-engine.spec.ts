// The site runs the wasm engine: the binary is fetched into the page/worker,
// a deterministic system transliterates, and no host-engine fallback fires.
import { expect, test } from "@playwright/test"

function collectFallbacks(page: import("@playwright/test").Page): string[] {
  const warnings: string[] = []
  page.on("console", (m) => {
    if (m.type() === "warning" && m.text().includes("[interscript]")) warnings.push(m.text())
  })
  return warnings
}

test("playground transliterates through the wasm engine", async ({ page }) => {
  const warnings = collectFallbacks(page)
  const wasmFetched = page.waitForResponse((r) => /engine_bg[^/]*\.wasm/.test(r.url()), { timeout: 30_000 })
  await page.goto("/playground")
  await page.fill("#input", "Антон Павлович Чехов")
  await page.fill("#filter", "bgnpcgn-rus")
  await page.selectOption("#system", { index: 0 })
  await page.click("#run")
  const out = page.locator("#output")
  await expect(out).not.toBeEmpty({ timeout: 30_000 })
  await expect(out).toContainText("Anton")
  expect((await wasmFetched).ok()).toBe(true)
  expect(warnings).toEqual([])
})

test("embed widget transliterates through the wasm engine", async ({ page }) => {
  const warnings = collectFallbacks(page)
  const wasmFetched = page.waitForResponse((r) => /engine_bg[^/]*\.wasm/.test(r.url()), { timeout: 30_000 })
  await page.goto("/embed?system=iso-rus-Cyrl-Latn-9-2026&input=Кириллица")
  const out = page.locator(".output")
  await expect(out).not.toBeEmpty({ timeout: 30_000 })
  await expect(out).toHaveText("Kirillica")
  expect((await wasmFetched).ok()).toBe(true)
  expect(warnings).toEqual([])
})

test("API playground transliterates through the wasm engine (main thread)", async ({ page }) => {
  const warnings = collectFallbacks(page)
  const wasmFetched = page.waitForResponse((r) => /engine_bg[^/]*\.wasm/.test(r.url()), { timeout: 30_000 })
  await page.goto("/api")
  const russian = page.locator("#pg-system option[value='bgnpcgn-rus-Cyrl-Latn-1947']")
  if (await russian.count()) await page.selectOption("#pg-system", "bgnpcgn-rus-Cyrl-Latn-1947")
  await page.fill("#pg-input", "Антон Павлович Чехов")
  const out = page.locator(".pg-output")
  await expect(out).not.toBeEmpty({ timeout: 30_000 })
  await expect(out).not.toContainText("Error")
  expect((await wasmFetched).ok()).toBe(true)
  expect(warnings).toEqual([])
})
