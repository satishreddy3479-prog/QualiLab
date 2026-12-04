import { test, expect, attachRuntimeErrorTracker, enterWorkspace, openBackstage, assertActiveWorkbenchNonEmpty } from "./pw";

test.describe("Phase 2 — 160 Workspace Tools & 11 Structured Roadmaps", () => {
  test("Backstage modal entrypoints (button + Ctrl+K), category filter pills, pinned filter & search", async ({ page }) => {
    const tracker = attachRuntimeErrorTracker(page);
    await enterWorkspace(page);

    // 1. Open Backstage via "+ New Tool / Template (160)"
    await openBackstage(page);
    await expect(page.locator(".ws-new-modal .mt-dialog-header")).toContainText("160 Tools");
    await expect(page.locator(".ws-new-modal .mt-dialog-header")).toContainText("11 Roadmaps");

    const tileCountAll = await page.locator(".ws-new-modal .ws-tool-tile").count();
    expect(tileCountAll).toBe(160);

    // Close modal
    await page.locator(".ws-new-modal .mt-dialog-header button").click();
    await expect(page.locator(".ws-new-modal")).toBeHidden();

    // 2. Open Backstage via Ctrl+K Command Palette
    await page.keyboard.press("Control+k");
    await page.waitForLoadState("networkidle");
    const cmdInput = page.locator(".cmdk-input, input[placeholder*='Search'], .palette-input").first();
    await expect(cmdInput).toBeVisible();
    await cmdInput.fill("New Tool / Template Gallery");
    await page.locator(".cmdk-item, .palette-item", { hasText: "New Tool / Template Gallery" }).first().click();
    await expect(page.locator(".ws-new-modal")).toBeVisible();

    // 3. Test every category filter pill + Pinned pill
    const pills = page.locator(".ws-cat-pills button");
    const pillCount = await pills.count();
    expect(pillCount).toBeGreaterThanOrEqual(10);

    for (let i = 0; i < pillCount; i++) {
      const pill = pills.nth(i);
      const label = (await pill.innerText()).trim();
      await pill.click();
      const count = await page.locator(".ws-new-modal .ws-tool-tile").count();
      expect(count, `Category pill "${label}" returned 0 tools`).toBeGreaterThan(0);
    }

    // Return to All before testing search
    await pills.filter({ hasText: /^All$/ }).click();
    await expect(page.locator(".ws-new-modal .ws-tool-tile")).toHaveCount(160);

    // 4. Live Search queries
    const searchInput = page.locator(".ws-new-search-bar input");
    const queries = [
      { q: "fishbone", expectText: "Fishbone" },
      { q: "vsm", expectText: "Value Stream Map" },
      { q: "fmea", expectText: "FMEA" },
      { q: "a3", expectText: "A3 Form" },
      { q: "monte carlo", expectText: "Monte Carlo Simulation" },
      { q: "5w1h", expectText: "5W1H" },
    ];
    for (const { q, expectText } of queries) {
      await searchInput.fill(q);
      const tiles = page.locator(".ws-new-modal .ws-tool-tile");
      const cnt = await tiles.count();
      expect(cnt, `Search "${q}" returned 0 tools`).toBeGreaterThan(0);
      await expect(page.locator(".ws-new-modal .ws-tools-grid")).toContainText(expectText);
    }

    await searchInput.fill("");
    tracker.assertClean();
  });

  test("Instantiate ALL 136 Workspace tools sequentially with non-empty render and zero errors", async ({ page }) => {
    const tracker = attachRuntimeErrorTracker(page);
    await enterWorkspace(page);

    const catalogRes = await page.request.get("/api/workspace/catalog");
    expect(catalogRes.ok()).toBeTruthy();
    const catalog = await catalogRes.json();
    const totalExpected = catalog.diagrams.length + catalog.forms.length + 1;
    expect(totalExpected).toBe(160);

    // Start cleanly in a Tools-Only Project
    await openBackstage(page);
    await page.locator(".ws-new-search-bar button", { hasText: "Create a Tools-Only Project" }).click();
    await page.waitForLoadState("networkidle");

    const launchedNames: string[] = [];

    for (let idx = 0; idx < totalExpected; idx++) {
      // Periodically reset Tools-Only Project every 25 tools so sidebar & DOM stay lean
      if (idx > 0 && idx % 25 === 0) {
        await page.locator(".menu-bar .menu-trigger", { hasText: "File" }).click();
        await page.locator(".menu-dropdown .menu-entry", { hasText: "New Tools-Only Project" }).click();
        await page.waitForLoadState("networkidle");
      }

      await openBackstage(page);
      const tile = page.locator(".ws-new-modal .ws-tool-tile").nth(idx);
      const toolName = (await tile.locator(".ws-tile-name").innerText()).trim();
      launchedNames.push(toolName);
      await tile.click();
      await expect(page.locator(".ws-new-modal")).toBeHidden();

      await assertActiveWorkbenchNonEmpty(page);
    }

    expect(new Set(launchedNames).size).toBe(160);
    tracker.assertClean();
  });

  test("Create Tools-Only Project & all 11 Structured Roadmaps and open every recommended phase tool", async ({ page }) => {
    const tracker = attachRuntimeErrorTracker(page);
    await enterWorkspace(page);

    const catalogRes = await page.request.get("/api/workspace/catalog");
    expect(catalogRes.ok()).toBeTruthy();
    const catalog = await catalogRes.json();
    expect(catalog.roadmaps.length).toBe(11);

    // Verify Tools-Only mode hides phase blocks
    await openBackstage(page);
    await page.locator(".ws-new-search-bar button", { hasText: "Create a Tools-Only Project" }).click();
    await expect(page.locator(".ws-roadmap-chip")).toHaveText("TOOLS-ONLY");
    await expect(page.locator(".ws-explorer-tree .ws-phase-block")).toHaveCount(0);

    // Loop through all 9 structured roadmaps
    for (const rm of catalog.roadmaps as { id: string; name: string; phases: { id: string; name: string; recommendedTools: string[] }[] }[]) {
      await openBackstage(page);
      await page.locator(".ws-new-projects-col .ws-proj-card", { hasText: rm.name }).click();
      await page.waitForLoadState("networkidle");
      await expect(page.locator(".ws-new-modal")).toBeHidden();

      // Check Explorer shows exact number of phases
      const phaseBlocks = page.locator(".ws-explorer-tree .ws-phase-block");
      await expect(phaseBlocks).toHaveCount(rm.phases.length);

      // Open default initial item
      const defaultItems = page.locator(".ws-explorer-tree .ws-tree-item");
      const defCount = await defaultItems.count();
      expect(defCount).toBeGreaterThanOrEqual(1);
      for (let d = 0; d < defCount; d++) {
        await defaultItems.nth(d).click();
        await assertActiveWorkbenchNonEmpty(page);
      }

      // Click each recommended tool chip in every phase
      for (let p = 0; p < rm.phases.length; p++) {
        const block = phaseBlocks.nth(p);
        await expect(block.locator(".ws-phase-name")).toContainText(rm.phases[p].name);
        const chips = block.locator(".ws-rec-chips button");
        const chipCount = await chips.count();
        for (let c = 0; c < chipCount; c++) {
          await chips.nth(c).click();
          await assertActiveWorkbenchNonEmpty(page);
        }
      }
    }

    tracker.assertClean();
  });
});
