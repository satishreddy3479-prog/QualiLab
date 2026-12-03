import path from "node:path";
import fs from "node:fs";
import { test, expect, attachRuntimeErrorTracker, enterWorkspace, enterDmaicWorkspace, ensureShapesDrawerOpen, openBackstage } from "./pw";

const SHOTS_DIR = path.resolve(__dirname, "screenshots");

test.describe("Phase 5 — Global Shell, Top Menus, Locking, Explorer, Persistence & Exports", () => {
  test.beforeAll(() => {
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
  });

  test("Verify every Top Menu Bar dropdown (File, Edit, Insert, Project, Tools, View, Help) & Day/Night theme", async ({ page }) => {
    const tracker = attachRuntimeErrorTracker(page);
    await enterWorkspace(page);

    const menus = ["File", "Edit", "Insert", "Project", "Tools", "View", "Help"] as const;
    for (const m of menus) {
      await page.locator(".menu-bar .menu-trigger", { hasText: new RegExp(`^${m}$`) }).click();
      await expect(page.locator(".menu-dropdown .menu-entry").first()).toBeVisible();
      const count = await page.locator(".menu-dropdown .menu-entry").count();
      expect(count, `Menu "${m}" has no items`).toBeGreaterThanOrEqual(3);
      // Close menu before next
      await page.mouse.click(10, 10);
    }

    // Exercise MS-Office Insert -> Shapes flyout directly from Blank screen, then VSM + adaptive VSM menu!
    await page.locator(".menu-bar .menu-trigger", { hasText: /^Insert$/ }).click();
    await page.locator(".menu-dropdown .menu-entry", { hasText: "Shapes & Stencils" }).hover();
    await expect(page.locator(".ws-insert-shapes-panel")).toBeVisible();
    await page.locator(".ws-insert-shape-btn", { hasText: /^Decision$/ }).click();
    await expect(page.locator(".ws-canvas-shell")).toBeVisible();
    await expect(page.locator(".ws-shape-group", { hasText: "Decision" })).toBeVisible();
    await expect(page.locator(".menu-bar .menu-trigger", { hasText: /^Diagram$/ })).toBeVisible();

    // Switch via Insert -> Value Stream Map (4-Process) & verify adaptive VSM menu
    await page.locator(".menu-bar .menu-trigger", { hasText: /^Insert$/ }).click();
    await page.locator(".menu-dropdown .menu-entry", { hasText: "Value Stream Map (4-Process)" }).click();
    await expect(page.locator(".ws-canvas-metrics-bar")).toContainText("Process Cycle Efficiency");
    await expect(page.locator(".menu-bar .menu-trigger", { hasText: /^VSM$/ })).toBeVisible();

    await page.locator(".menu-bar .menu-trigger", { hasText: /^VSM$/ }).click();
    await page.locator(".menu-dropdown .menu-entry", { hasText: "Clone Current VSM" }).click();
    await expect(page.locator(".ws-tree-item.active")).toContainText("Future State");

    await page.locator(".menu-bar .menu-trigger", { hasText: /^Edit$/ }).click();
    await page.locator(".menu-dropdown .menu-entry", { hasText: "Edit Data Definitions" }).click();
    await expect(page.locator(".ws-datadef-modal")).toBeVisible();
    await page.locator(".ws-datadef-modal .mt-dialog-header button").click();

    await page.locator(".menu-bar .menu-trigger", { hasText: /^View$/ }).click();
    await page.locator(".menu-dropdown .menu-entry", { hasText: "Midnight Observatory" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.screenshot({ path: path.join(SHOTS_DIR, "phase5-night.png") });

    await page.locator(".menu-bar .menu-trigger", { hasText: /^View$/ }).click();
    await page.locator(".menu-dropdown .menu-entry", { hasText: "Daylight Studio" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    await page.locator(".menu-bar .menu-trigger", { hasText: /^Help$/ }).click();
    await page.locator(".menu-dropdown .menu-entry", { hasText: "Engine Validation Certificate" }).click();
    await expect(page.locator(".mt-dialog", { hasText: "Statistical Engine Validation Certificate" })).toBeVisible();
    await page.locator(".mt-dialog button", { hasText: "Done" }).click();

    await page.locator(".menu-bar .menu-trigger", { hasText: /^Project$/ }).click();
    await page.locator(".menu-dropdown .menu-entry", { hasText: "Switch to 8D Roadmap" }).click();
    await expect(page.locator(".ws-roadmap-chip")).toHaveText("8D");
    await page.screenshot({ path: path.join(SHOTS_DIR, "phase5-8d-adaptive.png") });

    // Capture Blank Initial Workspace screenshot cleanly via File -> New Blank Workspace
    await page.locator(".menu-bar .menu-trigger", { hasText: /^File$/ }).click();
    await page.locator(".menu-dropdown .menu-entry", { hasText: "New Blank Workspace" }).click();
    await expect(page.locator(".ws-blank-canvas")).toBeVisible();
    await page.screenshot({ path: path.join(SHOTS_DIR, "phase5-blank-start.png") });

    tracker.assertClean();
  });

  test("Explorer rename, phase status, duplicate, reorder, delete & strict Study Lock / VALIDATED", async ({ page }) => {
    const tracker = attachRuntimeErrorTracker(page);
    await enterDmaicWorkspace(page);

    // 1. Project rename sets Unsaved indicator
    const titleInput = page.locator(".ws-proj-title-input");
    await titleInput.fill("Line 7 Bearing Line");
    await expect(page.locator(".status-bar")).toContainText("Unsaved •");

    // 2. Phase status dropdown update
    const phaseStatus = page.locator(".ws-phase-status").first();
    await phaseStatus.selectOption("Complete");
    await expect(phaseStatus).toHaveValue("Complete");

    // 3. Add a Form (Project Charter), Duplicate & Reorder & Delete in Explorer
    await page.locator(".ws-rec-chips button", { hasText: "project charter" }).first().click();
    await expect(page.locator(".ws-form-page")).toBeVisible();

    const treeCountBefore = await page.locator(".ws-explorer-tree .ws-tree-item").count();
    await page.locator(".ws-tree-item.active button[title='Duplicate Tool']").click();
    await expect(page.locator(".ws-explorer-tree .ws-tree-item")).toHaveCount(treeCountBefore + 1);
    await expect(page.locator(".ws-tree-item.active")).toContainText("(Copy)");

    // Reorder Copy Up & Delete Copy
    await page.locator(".ws-tree-item.active button[title='Move Up']").click();
    await page.locator(".ws-tree-item.active button[title='Delete Tool']").click();
    await expect(page.locator(".ws-explorer-tree .ws-tree-item")).toHaveCount(treeCountBefore);

    // 4. Verify VALIDATED badge & select Project Charter before Study Lock check
    await expect(page.locator(".engine-shield-pill")).toContainText("VALIDATED");
    await page.locator(".ws-tree-item", { hasText: "Project Charter" }).first().click();
    await expect(page.locator(".ws-form-page")).toBeVisible();

    // 5. Lock Study strictly disables Form, Canvas, Explorer & Inspector controls
    await page.locator("button chrome-pill-btn, button", { hasText: "Lock Study" }).first().click();
    const lockDlg = page.locator(".mt-dialog", { hasText: "Finalize & Lock Study" });
    await lockDlg.locator("input").nth(0).fill("QA Lead Engineer");
    await lockDlg.locator("input").nth(1).fill("PN-9981-BRK");
    await lockDlg.locator("button", { hasText: "Lock Study (Read-Only)" }).click();

    await expect(page.locator("button", { hasText: /^Locked$/ })).toBeVisible();
    await expect(titleInput).toBeDisabled();
    await expect(phaseStatus).toBeDisabled();
    await expect(page.locator(".ws-top-actions .ws-btn-accent")).toBeDisabled();
    await expect(page.locator(".ws-form-title-input")).toBeDisabled();
    await expect(page.locator(".ws-form-actions button", { hasText: "Recalculate" })).toBeDisabled();

    // Switch to Process Flow while locked -> open Shapes drawer & verify palette chips disabled
    await page.locator(".ws-tree-item", { hasText: "Current Process Flow" }).click();
    await ensureShapesDrawerOpen(page);
    await expect(page.locator(".ws-palette-chip").first()).toBeDisabled();
    await page.screenshot({ path: path.join(SHOTS_DIR, "phase5-locked.png") });

    // Unlock Study restores editing
    await page.locator("button", { hasText: /^Locked$/ }).click();
    await page.locator(".mt-dialog button", { hasText: "Unlock Study for Editing" }).click();
    await expect(titleInput).toBeEnabled();
    await expect(page.locator(".ws-palette-chip").first()).toBeEnabled();

    tracker.assertClean();
  });

  test("Save Template, .qlab Persistence Reload & Exports (Clean White SVG, PNG, PDF, DOCX, XLSX, JSON)", async ({ page }) => {
    const tracker = attachRuntimeErrorTracker(page);
    await enterDmaicWorkspace(page);

    // 1. Save Template (using window.prompt dialog handler) & instantiate in a fresh project
    await page.locator(".ws-proj-title-input").fill("Persisted Bearing Study");
    page.once("dialog", async (dlg) => {
      await dlg.accept("My Custom Flow Template");
    });
    await page.locator(".ws-top-actions button", { hasText: "Save Template" }).click();

    // Start new Tools-Only Project -> My Saved Templates persists -> instantiate saved template!
    await page.locator(".menu-bar .menu-trigger", { hasText: /^File$/ }).click();
    await page.locator(".menu-dropdown .menu-entry", { hasText: "New Tools-Only Project" }).click();
    await openBackstage(page);
    await page.locator(".ws-cat-pills button", { hasText: "My Saved Templates" }).click();
    await expect(page.locator(".ws-new-modal .ws-tool-tile", { hasText: "My Custom Flow Template" })).toBeVisible();
    await page.locator(".ws-new-modal .ws-tool-tile", { hasText: "My Custom Flow Template" }).click();
    await expect(page.locator(".ws-tree-item.active")).toContainText("My Custom Flow Template");

    // 2. Rename project & Save .qlab file -> reset -> Open .qlab file -> verify persistence!
    await page.locator(".ws-proj-title-input").fill("Saved Archive QLAB Project");
    await expect(page.locator(".status-bar")).toContainText("Unsaved •");

    const qlabDlPromise = page.waitForEvent("download");
    await page.locator(".menu-bar .menu-trigger", { hasText: /^File$/ }).click();
    await page.locator(".menu-dropdown .menu-entry", { hasText: "Save Project (.qlab)" }).click();
    const qlabDl = await qlabDlPromise;
    expect(qlabDl.suggestedFilename()).toContain(".qlab");
    const qlabPath = path.resolve(SHOTS_DIR, "test-project.qlab");
    await qlabDl.saveAs(qlabPath);
    await expect(page.locator(".status-bar")).not.toContainText("Unsaved •");

    // Reset to blank DMAIC then reload saved .qlab
    await page.locator(".menu-bar .menu-trigger", { hasText: /^File$/ }).click();
    await page.locator(".menu-dropdown .menu-entry", { hasText: "New DMAIC Project" }).click();
    await expect(page.locator(".ws-proj-title-input")).toHaveValue("DMAIC Improvement Project");

    await page.locator("input[type='file'][accept*='.qlab']").setInputFiles(qlabPath);
    await expect(page.locator(".ws-proj-title-input")).toHaveValue("Saved Archive QLAB Project");
    await expect(page.locator(".ws-tree-item", { hasText: "My Custom Flow Template" })).toBeVisible();

    // 3. Test Canvas SVG + every Export menu format (PDF, DOCX, XLSX, PNG, JSON)
    await page.locator(".ws-tree-item", { hasText: "My Custom Flow Template" }).click();

    const svgDlPromise = page.waitForEvent("download");
    await page.locator(".ws-canvas-toolbar button[title='Download Crisp White SVG']").click();
    const svgDl = await svgDlPromise;
    expect(svgDl.suggestedFilename()).toMatch(/\.svg$/i);
    const svgPath = path.resolve(SHOTS_DIR, svgDl.suggestedFilename());
    await svgDl.saveAs(svgPath);
    const svgXml = fs.readFileSync(svgPath, "utf-8");
    expect(svgXml).toContain('fill="#FFFFFF"');
    expect(svgXml).not.toContain("ws-bg-rect");
    expect(svgXml).not.toContain("ws-grid-pat");
    expect(svgXml).not.toContain("ws-no-export");

    const exportFormats = [
      { label: "Export PDF Report (.pdf)", ext: /\.pdf$/i },
      { label: "Export Word Report (.docx)", ext: /\.docx$/i },
      { label: "Export Excel Workbook (.xlsx)", ext: /\.xlsx$/i },
      { label: "Export Diagram PNG (.png)", ext: /\.png$/i },
      { label: "Export Report JSON (.json)", ext: /\.json$/i },
    ];
    for (const { label, ext } of exportFormats) {
      const dlPromise = page.waitForEvent("download");
      await page.locator(".ws-export-dropdown-wrap > button").click();
      await page.locator(".ws-export-menu button", { hasText: label }).click();
      const dl = await dlPromise;
      expect(dl.suggestedFilename()).toMatch(ext);
      const saveFile = path.resolve(SHOTS_DIR, dl.suggestedFilename());
      await dl.saveAs(saveFile);
      expect(fs.statSync(saveFile).size).toBeGreaterThan(100);
    }

    tracker.assertClean();
  });
});
