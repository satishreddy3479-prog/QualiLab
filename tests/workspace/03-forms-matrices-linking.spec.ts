import path from "node:path";
import fs from "node:fs";
import { test, expect, attachRuntimeErrorTracker, enterWorkspace, enterDmaicWorkspace, openBackstage, type Page } from "./pw";

const SHOTS_DIR = path.resolve(__dirname, "screenshots");

async function launchToolByName(page: Page, name: string) {
  await openBackstage(page);
  await page.locator(".ws-new-search-bar input").fill(name);
  await page.locator(".ws-new-modal .ws-tool-tile", { hasText: name }).first().click();
  await expect(page.locator(".ws-new-modal")).toBeHidden();
  await page.waitForLoadState("networkidle");
}

test.describe("Phase 4 — Forms, Matrices, Monte Carlo & Cross-Tool Linking", () => {
  test.beforeAll(() => {
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
  });

  test("Quality & Lean Forms: A3, 8D, DFMEA, PFMEA AIAG-VDA, Control Plan, SIPOC, RACI, Pugh, QFD, 5S, SWOT, PDCA, Capture", async ({ page }) => {
    const tracker = attachRuntimeErrorTracker(page);
    await enterWorkspace(page);

    // 1. A3 Form — nested storyboard boxes + repeating action table + adaptive Form menu
    await launchToolByName(page, "A3 Form");
    await expect(page.locator(".menu-bar .menu-trigger", { hasText: /^Form$/ })).toBeVisible();
    await expect(page.locator(".ws-a3-board")).toBeVisible();
    await page.locator(".ws-a3-card textarea").first().fill("Scrap spikes on Shift 2 lathe stations");
    await page.locator(".ws-form-card button", { hasText: "Add Row" }).first().click();
    await page.locator(".ws-form-actions button", { hasText: "Recalculate" }).click();
    await page.waitForLoadState("networkidle");

    // 2. 8D Methodology forms (Is/Is Not, D3 Containment, D0-D8 Report)
    for (const dTool of ["Is / Is Not Problem Matrix", "8D Action Items & Containment Log", "8D Internal Report"]) {
      await launchToolByName(page, dTool);
      await expect(page.locator(".ws-form-page")).toBeVisible();
      const addBtn = page.locator(".ws-form-card button", { hasText: "Add Row" }).first();
      if (await addBtn.isVisible()) {
        await addBtn.click();
      }
      await page.locator(".ws-form-actions button", { hasText: "Recalculate" }).click();
    }
    await expect(page.locator(".ws-8d-banner")).toContainText("D0 Prepare");

    // 3. DFMEA (Traditional) S/O/D -> RPN=504 & PFMEA (AIAG-VDA) S/O/D -> AP='H'
    await launchToolByName(page, "DFMEA (Design FMEA - Traditional)");
    await page.locator(".ws-form-card button", { hasText: "Add Row" }).first().click();
    const dfmeaRow = page.locator(".ws-edit-table tbody tr").last();
    const dfNums = dfmeaRow.locator("input[type='number']");
    await expect(dfNums.first()).toBeVisible();
    const dCnt = await dfNums.count();
    expect(dCnt).toBeGreaterThanOrEqual(3);
    await dfNums.nth(dCnt - 3).fill("9");
    await dfNums.nth(dCnt - 2).fill("8");
    await dfNums.nth(dCnt - 1).fill("7");
    await page.locator(".ws-form-actions button", { hasText: "Recalculate" }).click();
    await page.waitForLoadState("networkidle");
    await expect(dfmeaRow).toContainText("504");

    await launchToolByName(page, "AIAG-VDA PFMEA");
    await page.locator(".ws-form-card button", { hasText: "Add Row" }).first().click();
    const lastRow = page.locator(".ws-edit-table tbody tr").last();
    const numInputs = lastRow.locator("input[type='number']");
    await expect(numInputs.first()).toBeVisible();
    const nCnt = await numInputs.count();
    expect(nCnt).toBeGreaterThanOrEqual(3);
    await numInputs.nth(nCnt - 3).fill("9");
    await numInputs.nth(nCnt - 2).fill("8");
    await numInputs.nth(nCnt - 1).fill("7");
    await page.locator(".ws-form-actions button", { hasText: "Recalculate" }).click();
    await page.waitForLoadState("networkidle");
    await expect(lastRow.locator(".ws-formula-pill")).toHaveText("H");
    await page.screenshot({ path: path.join(SHOTS_DIR, "phase4-pfmea.png") });

    // 4. Control Plan cascade from FMEA
    await launchToolByName(page, "Control Plan");
    await page.locator(".ws-special-actions button", { hasText: "Import High AP / High RPN Items from FMEA" }).click();
    await expect(page.locator(".ws-edit-table tbody tr").first()).not.toContainText("No rows yet");

    // 5. SIPOC, RACI Matrix, Pugh Matrix, QFD Phase 1 (Roof + HOW weights), 5S Audit, SWOT, PDCA, Stat Capture
    await launchToolByName(page, "SIPOC (Suppliers");
    await page.locator(".ws-form-card button", { hasText: "Add Row" }).first().click();

    await launchToolByName(page, "RACI Matrix");
    await page.locator(".ws-form-card button", { hasText: "Add Row" }).first().click();

    await launchToolByName(page, "Pugh Concept Selection Matrix");
    await page.locator(".ws-form-actions button", { hasText: "Recalculate" }).click();

    await launchToolByName(page, "House of Quality — Phase 1");
    await expect(page.locator(".ws-qfd-visual svg")).toBeVisible();
    await page.locator(".ws-form-actions button", { hasText: "Recalculate" }).click();
    await expect(page.locator(".ws-qfd-visual svg")).toContainText("HOW 1");

    await launchToolByName(page, "5S Audit & Radar Scorecard");
    await page.locator(".ws-form-actions button", { hasText: "Recalculate" }).click();

    await launchToolByName(page, "SWOT Analysis (2x2 Grid)");
    await expect(page.locator(".ws-swot-grid")).toBeVisible();

    await launchToolByName(page, "PDCA Project Tracking Form");
    await expect(page.locator(".ws-pdca-grid")).toBeVisible();
    await page.locator("button", { hasText: /Start Next PDCA Cycle/ }).click();
    await expect(page.locator(".ws-pdca-bar")).toContainText("PDCA Cycle #2");

    await launchToolByName(page, "Capability Analysis");
    await page.locator(".ws-form-actions button", { hasText: "Recalculate" }).click();

    tracker.assertClean();
  });

  test("Monte Carlo Simulation: Normal + Triangular + Uniform distributions, histogram, stats, Sensitivity & Optimization", async ({ page }) => {
    const tracker = attachRuntimeErrorTracker(page);
    await enterWorkspace(page);

    await launchToolByName(page, "Monte Carlo Simulation");
    await expect(page.locator(".ws-mc-page")).toBeVisible();

    // Change second input (X2) from Normal -> Triangular (min/mode/max) while X1=Normal, X3=Uniform
    const inputRows = page.locator(".ws-mc-page section.ws-form-card").first().locator("tbody tr");
    await expect(inputRows).toHaveCount(3);
    await inputRows.nth(1).locator("select").first().selectOption("triangular");

    // Fill Triangular min / mode / max cleanly
    const triNums = inputRows.nth(1).locator("input[type='number']");
    await triNums.nth(0).fill("4.5");
    await triNums.nth(1).fill("5.0");
    await triNums.nth(2).fill("5.6");

    // Run Simulation
    await page.locator(".ws-mc-page button", { hasText: "Run Simulation" }).click();
    await page.waitForLoadState("networkidle");
    await expect(page.locator(".ws-mc-page")).toContainText("% Out of Spec");
    await expect(page.locator(".ws-mc-page svg.ws-inline-svg").first()).toBeVisible();

    // Sensitivity Analysis
    await page.locator(".ws-mc-page button", { hasText: "Sensitivity Analysis" }).click();
    await page.waitForLoadState("networkidle");
    await expect(page.locator(".ws-mc-page")).toContainText("StDev Variation Sweep");

    // Parameter Optimization (CRN)
    await page.locator(".ws-mc-page button", { hasText: "Parameter Optimization (CRN)" }).click();
    await page.waitForLoadState("networkidle");
    await expect(page.locator(".ws-mc-page")).toContainText("Optimal Parameter Settings (CRN)");

    await page.screenshot({ path: path.join(SHOTS_DIR, "phase4-monte-carlo.png") });
    tracker.assertClean();
  });

  test("Cross-Tool Data Sharing: Data Definitions propagation + Send X/Y -> C&E + live rename sync", async ({ page }) => {
    const tracker = attachRuntimeErrorTracker(page);
    await enterDmaicWorkspace(page);

    // 1. Update global Project Title in Data Definitions and confirm Project Charter inherits it
    await page.locator(".ws-top-actions button", { hasText: "Data Definitions" }).click();
    await expect(page.locator(".ws-datadef-modal")).toBeVisible();
    const titleField = page.locator(".ws-datadef-modal tbody tr", { hasText: "project_title" }).locator("input");
    await titleField.fill("Synced Brake Rotor Study");
    await page.locator(".ws-datadef-modal .mt-dialog-header button").click();

    await launchToolByName(page, "Project Charter");
    await expect(page.locator(".ws-form-page input[value='Synced Brake Rotor Study']")).toBeVisible();

    // 2. Switch back to Current Process Flow, trigger Send Process X/Y -> C&E from adaptive Diagram menu
    await page.locator(".ws-tree-item", { hasText: "Current Process Flow" }).click();
    await page.locator(".menu-bar .menu-trigger", { hasText: /^Diagram$/ }).click();
    await page.locator(".menu-dropdown .menu-entry", { hasText: "Send Process X/Y" }).click();
    await page.waitForLoadState("networkidle");

    await expect(page.locator(".ws-form-title-input")).toHaveValue(/C&E Matrix/);
    await expect(page.locator(".ws-edit-table tbody input[value='Receive & Inspect']")).toBeVisible();
    await expect(page.locator(".ws-edit-table tbody")).toContainText("207");

    // 3. Live Rename Sync: rename "Receive & Inspect" on diagram -> C&E Matrix updates automatically!
    await page.locator(".ws-tree-item", { hasText: "Current Process Flow" }).click();
    await page.locator(".ws-shape-group", { hasText: "Receive & Inspect" }).dispatchEvent("mousedown", { bubbles: true });
    await page.locator(".ws-inspector label.ws-fld", { hasText: /^Label/ }).locator("input").fill("Ultrasonic Scan Step");

    await page.locator(".ws-tree-item", { hasText: "C&E Matrix" }).click();
    await expect(page.locator(".ws-edit-table tbody input[value='Ultrasonic Scan Step']")).toBeVisible();

    // 4. Verify Phase 4-5 Forms (Project Today, P-Diagram, Harvey Balls Matrix) & Freeze Headers / Row Reorder
    await launchToolByName(page, "P-Diagram");
    await expect(page.locator(".ws-form-title-input")).toHaveValue(/P-Diagram/);
    await expect(page.locator(".ws-tbl-hdr button", { hasText: "Freeze Headers" }).first()).toBeVisible();
    await page.locator(".ws-tbl-hdr button", { hasText: "Freeze Headers" }).first().click();
    await expect(page.locator(".ws-table-scroll.frozen").first()).toBeVisible();

    await launchToolByName(page, "Harvey Balls Matrix");
    await page.locator(".ws-tbl-hdr button", { hasText: "Add Row" }).first().click();
    await page.locator(".ws-tbl-hdr button", { hasText: "Add Row" }).first().click();
    const rowInputs = page.locator(".ws-edit-table tbody tr td:nth-child(2) input");
    await rowInputs.nth(0).fill("Criteria Alpha");
    await rowInputs.nth(1).fill("Criteria Beta");
    await page.locator(".ws-edit-table tbody tr").nth(1).locator("button[title='Move Row Up']").click();
    await expect(page.locator(".ws-edit-table tbody tr").nth(0).locator("td:nth-child(2) input")).toHaveValue("Criteria Beta");

    tracker.assertClean();
  });
});
