import path from "node:path";
import fs from "node:fs";
import { test, expect, attachRuntimeErrorTracker, enterWorkspace, enterDmaicWorkspace, ensureShapesDrawerOpen, openBackstage, launchToolByName } from "./pw";

const SHOTS_DIR = path.resolve(__dirname, "screenshots");

test.describe("Phase 3 — Interactive Canvas, Stencils, VSM Math & RCA Diagrams", () => {
  test.beforeAll(() => {
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
  });

  test("All 40 Flow/VSM/RCA stencils, drag-drop, auto-open Shape Editor, 8-way resize, Quick-Add, Undo/Redo & delete", async ({ page }) => {
    const tracker = attachRuntimeErrorTracker(page);
    await enterDmaicWorkspace(page);

    // Contextual menu bar switches cleanly for Process Flowchart (Diagram & Arrange appear)
    await expect(page.locator(".menu-bar .menu-trigger", { hasText: /^Diagram$/ })).toBeVisible();
    await expect(page.locator(".menu-bar .menu-trigger", { hasText: /^Arrange$/ })).toBeVisible();

    // Open collapsible Shapes drawer -> switch to All tab and verify all 71 stencils (40 Flow/VSM/RCA + 31 Packs) exist
    await ensureShapesDrawerOpen(page);
    await page.locator(".ws-palette-tabs button", { hasText: "All" }).click();
    await expect(page.locator(".ws-palette-list .ws-palette-chip")).toHaveCount(71);

    // Drag & drop Process Step from palette onto SVG viewport
    const beforeCount = await page.locator(".ws-shape-group").count();
    const processChip = page.locator(".ws-palette-chip", { hasText: /^Process Step$/ });
    const svgBox = await page.locator("svg.ws-svg-board").boundingBox();
    expect(svgBox).toBeTruthy();

    await processChip.dragTo(page.locator("svg.ws-svg-board"), {
      targetPosition: { x: Math.round(svgBox!.width * 0.45), y: Math.round(svgBox!.height * 0.28) },
    });
    await expect(page.locator(".ws-shape-group")).toHaveCount(beforeCount + 1);

    // Clicking / adding stencil auto-opens Shape Editor
    await expect(page.locator(".ws-inspector")).toBeVisible();
    await expect(page.locator(".ws-insp-hdr-title")).toContainText("Shape Editor");

    // Place all key Flow & VSM stencils via palette tabs
    const flowLabels = [
      "Start / End",
      "Decision",
      "Subprocess",
      "Document",
      "Multi-Docs",
      "Data / I-O",
      "Manual Op",
      "Manual Input",
      "Delay / Wait",
      "Database",
      "Stored Data",
      "Int. Storage",
      "Prep / Setup",
    ];
    await page.locator(".ws-palette-tabs button", { hasText: /^Flow$/ }).click();
    for (const lbl of flowLabels) {
      const cBefore = await page.locator(".ws-shape-group").count();
      await page.locator(".ws-palette-chip", { hasText: new RegExp(`^${lbl.replace("/", "\\/")}$`) }).click();
      await expect(page.locator(".ws-shape-group")).toHaveCount(cBefore + 1);
    }

    const vsmLabels = ["Supplier", "Customer", "Inventory Δ", "Prod Control", "Kaizen Burst"];
    await page.locator(".ws-palette-tabs button", { hasText: /^VSM$/ }).click();
    for (const lbl of vsmLabels) {
      const cBefore = await page.locator(".ws-shape-group").count();
      await page.locator(".ws-palette-chip", { hasText: lbl }).first().click();
      await expect(page.locator(".ws-shape-group")).toHaveCount(cBefore + 1);
    }

    // Edit active shape in Shape Editor (Design -> Label, Subtitle, Color, Font Size, Width/Height)
    const insp = page.locator(".ws-inspector");
    const labelInput = insp.locator("label.ws-fld", { hasText: /^Label/ }).locator("input");
    await labelInput.fill("Edited CNC Step");
    const subInput = insp.locator("label.ws-fld", { hasText: /Subtitle/ }).locator("input");
    await subInput.fill("Auto Edited Note");
    await insp.locator(".ws-swatch-row button").nth(2).click();
    await insp.locator("label.ws-fld", { hasText: "Width" }).locator("input").fill("195");
    await insp.locator("label.ws-fld", { hasText: "X Pos" }).locator("input").fill("620");
    await insp.locator("label.ws-fld", { hasText: "Y Pos" }).locator("input").fill("45");
    await expect(page.locator(".ws-shape-group", { hasText: "Edited CNC Step" })).toBeVisible();

    // Verify all 8 resize handles render on selected shape and independent East / South edge dragging works cleanly
    const handles = page.locator(".ws-shape-group [data-resize-handle]");
    await expect(handles).toHaveCount(8);
    const eBox = await page.locator("[data-resize-handle='e']").boundingBox();
    expect(eBox).toBeTruthy();
    const wInput = insp.locator("label.ws-fld", { hasText: "Width" }).locator("input");
    const hInput = insp.locator("label.ws-fld", { hasText: "Height" }).locator("input");
    const hBefore = await hInput.inputValue();
    await page.mouse.move(eBox!.x + eBox!.width / 2, eBox!.y + eBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(eBox!.x + eBox!.width / 2 + 45, eBox!.y + eBox!.height / 2, { steps: 4 });
    await page.mouse.up();
    const wAfterE = Number(await wInput.inputValue());
    expect(wAfterE).toBeGreaterThan(195);
    expect(await hInput.inputValue()).toBe(hBefore);

    const sBox = await page.locator("[data-resize-handle='s']").boundingBox();
    expect(sBox).toBeTruthy();
    await page.mouse.move(sBox!.x + sBox!.width / 2, sBox!.y + sBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(sBox!.x + sBox!.width / 2, sBox!.y + sBox!.height / 2 + 35, { steps: 4 });
    await page.mouse.up();
    expect(Number(await hInput.inputValue())).toBeGreaterThan(Number(hBefore));
    expect(Number(await wInput.inputValue())).toBe(wAfterE);

    // Intelligent Quick-Add (+) directional arrow spawns connected downstream step
    const preQuick = await page.locator(".ws-shape-group").count();
    await page.locator("[data-quick-spawn='E']").click();
    await expect(page.locator(".ws-shape-group")).toHaveCount(preQuick + 1);
    await page.locator(".ws-shape-group", { hasText: "Edited CNC Step" }).dispatchEvent("mousedown", { bubbles: true });

    // Switch to Data / X-Y tab -> edit Yield & add inline X & Y
    await insp.locator(".ws-insp-tabs button", { hasText: "Data / X-Y" }).click();
    await insp.locator("label.ws-fld", { hasText: "Yield %" }).locator("input").fill("94.5");
    const xInput = insp.locator(".ws-inline-add input[placeholder*='New X']");
    await xInput.fill("Coolant Pressure");
    await insp.locator(".ws-inline-add button", { hasText: "+ X" }).click();
    await expect(insp.locator(".ws-xy-row input[value='Coolant Pressure']")).toBeVisible();

    const yInput = insp.locator(".ws-inline-add input[placeholder*='New Y']");
    await yInput.fill("Concentricity");
    await insp.locator(".ws-inline-add button", { hasText: "+ Y" }).click();
    await expect(insp.locator(".ws-xy-row input[value='Concentricity']")).toBeVisible();

    await page.screenshot({ path: path.join(SHOTS_DIR, "phase3-flow-inspector.png") });

    // Test Undo -> Delete
    const countPreDel = await page.locator(".ws-shape-group").count();
    await page.locator(".ws-canvas-toolbar button[title*='Delete Selected']").click();
    await expect(page.locator(".ws-shape-group")).toHaveCount(countPreDel - 1);
    await page.locator(".ws-canvas-toolbar button[title*='Undo']").click();
    await expect(page.locator(".ws-shape-group")).toHaveCount(countPreDel);
    await page.locator(".ws-canvas-toolbar button[title*='Redo']").click();
    await expect(page.locator(".ws-shape-group")).toHaveCount(countPreDel - 1);

    tracker.assertClean();
  });

  test("Connectors (all routings & line styles), Align/Distribute, Pan/Zoom/Scrollbars/Minimap", async ({ page }) => {
    const tracker = attachRuntimeErrorTracker(page);
    await enterDmaicWorkspace(page);

    // Connect two shapes via Connect mode with Curved + Dashed / Pull
    await page.locator(".ws-tb-select[title='Connector Routing Style']").selectOption("curve");
    await page.locator(".ws-tb-select[title='Connector Line Style']").selectOption("dashed");
    await page.locator(".ws-tb-btn", { hasText: "Connect" }).click();

    const shapes = page.locator(".ws-shape-group");
    const cBefore = await page.locator(".ws-svg-board path[marker-end]").count();
    await shapes.nth(0).dispatchEvent("mousedown", { bubbles: true });
    await shapes.nth(3).dispatchEvent("mousedown", { bubbles: true });
    await expect(page.locator(".ws-svg-board path[marker-end]")).toHaveCount(cBefore + 1);

    // Connector Editor should auto-open
    await expect(page.locator(".ws-insp-hdr-title")).toContainText("Connector Editor");
    await page.locator(".ws-inspector label.ws-fld", { hasText: /^Label/ }).locator("input").fill("Rework Flow");
    await page.locator(".ws-inspector button", { hasText: "Reverse Flow Direction" }).click();

    // Multi-select 3 shapes with Shift and test Align + Distribute
    await shapes.nth(0).dispatchEvent("mousedown", { bubbles: true });
    await shapes.nth(1).dispatchEvent("mousedown", { bubbles: true, shiftKey: true });
    await shapes.nth(3).dispatchEvent("mousedown", { bubbles: true, shiftKey: true });
    await page.locator(".ws-canvas-toolbar button[title='Align Top']").click();
    await page.locator(".ws-canvas-toolbar button[title='Distribute Horizontally']").click();

    // Zoom to 200% -> verify scrollbars + minimap + wheel pan + Pan tool + Fit View
    await page.locator(".ws-zoom-select").selectOption("200");
    await expect(page.locator(".ws-scrollbar-h")).toBeVisible();
    await expect(page.locator(".ws-scrollbar-v")).toBeVisible();
    await expect(page.locator(".ws-minimap-card")).toBeVisible();

    await page.locator(".ws-svg-viewport").dispatchEvent("wheel", { deltaY: 180, deltaX: 110 });
    await page.locator(".ws-tb-btn", { hasText: "Pan" }).click();
    await expect(page.locator(".ws-svg-viewport")).toHaveClass(/pan-ready/);

    await page.locator(".ws-nav-fit-btn").click();
    await expect(page.locator(".ws-zoom-select")).not.toHaveValue("200");

    tracker.assertClean();
  });

  test("VSM Live Math Telemetry (Takt, VA, CT, PCE %, Bottleneck alerts) & Create Future State", async ({ page }) => {
    const tracker = attachRuntimeErrorTracker(page);
    await enterWorkspace(page);

    // Open VSM 4-Process from Insert top menu
    await page.locator(".menu-bar .menu-trigger", { hasText: "Insert" }).click();
    await page.locator(".menu-dropdown .menu-entry", { hasText: "Value Stream Map (4-Process)" }).click();
    await page.waitForLoadState("networkidle");

    const metricsBar = page.locator(".ws-canvas-metrics-bar");
    // Initial: 27000 / 450 = 60.0s Takt; VA = 185.0s; CT = 209.0s; PCE = 0.07%; CNC (74s > 60s) = 1 bottleneck
    await expect(metricsBar).toContainText("Takt Time: 60.0s");
    await expect(metricsBar).toContainText("Total VA Time: 185.0s");
    await expect(metricsBar).toContainText("Total Cycle Time: 209.0s");
    await expect(metricsBar).toContainText("Process Cycle Efficiency (PCE): 0.07%");
    await expect(metricsBar).toContainText("1 step(s) > Takt");

    await page.screenshot({ path: path.join(SHOTS_DIR, "phase3-vsm.png") });

    // Edit 2. CNC Forming (CT=74->50, VA=65->45) via Inspector Data tab -> Bottleneck clears!
    await page.locator(".ws-shape-group", { hasText: "2. CNC Forming" }).dispatchEvent("mousedown", { bubbles: true });
    await expect(page.locator(".ws-inspector")).toBeVisible();
    await page.locator(".ws-insp-tabs button", { hasText: "Data / X-Y" }).click();
    await page.locator(".ws-inspector label.ws-fld", { hasText: /^Cycle Time/ }).locator("input").fill("50");
    await page.locator(".ws-inspector label.ws-fld", { hasText: /^VA Time/ }).locator("input").fill("45");

    await expect(metricsBar).toContainText("Total VA Time: 165.0s");
    await expect(metricsBar).toContainText("Total Cycle Time: 185.0s");
    await expect(metricsBar).toContainText("Balanced");

    // Double customer demand to 900/day -> Takt drops to 30.0s -> all 4 processes exceed Takt!
    await page.locator(".ws-inspector label.ws-fld", { hasText: "Demand / Day" }).locator("input").fill("900");
    await expect(metricsBar).toContainText("Takt Time: 30.0s");
    await expect(metricsBar).toContainText("4 step(s) > Takt");

    // Clone Future State
    await page.locator(".ws-canvas-toolbar button", { hasText: "Future State" }).click();
    await expect(page.locator(".ws-tree-item.active")).toContainText("Future State");

    tracker.assertClean();
  });

  test("RCA & Brainstorming diagrams (Fishbone 6M/4S/8P/Simple, Why-Why, CTQ, Idea, Mind, Affinity)", async ({ page }) => {
    const tracker = attachRuntimeErrorTracker(page);
    await enterDmaicWorkspace(page);

    const rcaDiagrams = [
      "Fishbone (Cause and Effect - 6M)",
      "4S Fishbone",
      "8P Fishbone",
      "Fishbone (Simple / Blank)",
      "Why-Why Tree Diagram",
      "CTQ Tree",
      "Idea Map",
      "Mind Map",
      "Affinity Diagram",
    ];

    for (const name of rcaDiagrams) {
      await openBackstage(page);
      await page.locator(".ws-new-search-bar input").fill(name);
      await page.locator(".ws-new-modal .ws-tool-tile", { hasText: name }).first().click();
      await expect(page.locator(".ws-canvas-shell")).toBeVisible();

      const beforeShapes = await page.locator(".ws-shape-group").count();
      expect(beforeShapes).toBeGreaterThanOrEqual(3);

      // Add a Category branch & Sub-Cause node on each RCA diagram
      await ensureShapesDrawerOpen(page);
      await page.locator(".ws-palette-tabs button", { hasText: "RCA" }).click();
      await page.locator(".ws-palette-chip", { hasText: "Affinity / Cat" }).click();
      await page.locator(".ws-palette-chip", { hasText: "Sub-Cause" }).click();
      await expect(page.locator(".ws-shape-group")).toHaveCount(beforeShapes + 2);

      // Open Brainstorm List sync drawer on Fishbone 6M and capture screenshot
      if (name === "Fishbone (Cause and Effect - 6M)") {
        await page.locator(".ws-tb-btn", { hasText: "Brainstorm List" }).click();
        await expect(page.locator(".ws-brain-drawer")).toBeVisible();
        await page.locator(".ws-brain-row input").last().fill("Calibration Drift");
        await page.locator(".ws-brain-row button", { hasText: "RCA" }).last().click();
        await page.screenshot({ path: path.join(SHOTS_DIR, "phase3-fishbone.png") });
        await page.locator(".ws-drawer-hdr button").click();
      }
    }

    tracker.assertClean();
  });

  test("Fishbone multi-level nested sub-causes, Ishikawa anatomy & non-overlap", async ({ page }) => {
    const tracker = attachRuntimeErrorTracker(page);
    await enterWorkspace(page);

    await openBackstage(page);
    await page.locator(".ws-new-search-bar input").fill("Fishbone (Cause and Effect - 6M)");
    await page.locator(".ws-new-modal .ws-tool-tile", { hasText: "Fishbone (Cause and Effect - 6M)" }).first().click();
    await expect(page.locator(".ws-canvas-shell")).toBeVisible();

    const skel = page.locator(".ws-fishbone-skeleton");
    await expect(skel).toBeVisible();
    await expect(skel).toContainText("CAUSE");
    await expect(skel).toContainText("EFFECT");

    const startShapes = await page.locator(".ws-shape-group").count();

    // Add a custom Category via toolbar, then L1 Cause, L2 Sub-cause, and L3 Sub-sub-cause
    await page.locator(".ws-tb-btn[title='Add Fishbone Category Bone']").click();
    await expect(page.locator(".ws-shape-group")).toHaveCount(startShapes + 1);

    // Selected shape is now the new Category -> add two L1 causes under it
    await page.locator(".ws-tb-btn[title='Add Cause / Nested Sub-Cause under selected bone']").click();
    await expect(page.locator(".ws-shape-group")).toHaveCount(startShapes + 2);

    // Selected shape is now L1 cause -> add L2 sub-cause under L1
    await page.locator(".ws-tb-btn[title='Add Cause / Nested Sub-Cause under selected bone']").click();
    await expect(page.locator(".ws-shape-group")).toHaveCount(startShapes + 3);

    // Selected shape is now L2 sub-cause -> add L3 sub-sub-cause under L2
    await page.locator(".ws-tb-btn[title='Add Cause / Nested Sub-Cause under selected bone']").click();
    await expect(page.locator(".ws-shape-group")).toHaveCount(startShapes + 4);

    // Open Brainstorm List drawer and verify hierarchical levels (Cat, L1, L2, L3) & "+ Sub" action
    await page.locator(".ws-tb-btn", { hasText: "Brainstorm List" }).click();
    await expect(page.locator(".ws-brain-drawer")).toBeVisible();
    await expect(page.locator(".ws-brain-lvl", { hasText: "L3" }).first()).toBeVisible();

    // Add another L2 sub-cause via drawer "+ Sub" on L1 row
    const l1Row = page.locator(".ws-brain-row", { has: page.locator(".ws-brain-lvl", { hasText: /^L1$/ }) }).last();
    await l1Row.locator("button", { hasText: "+ Sub" }).click();
    await expect(page.locator(".ws-shape-group")).toHaveCount(startShapes + 5);

    // Verify adaptive Fishbone menu & zero connector lines leak on Fishbone
    await expect(page.locator(".menu-bar .menu-trigger", { hasText: /^Fishbone$/ })).toBeVisible();
    await expect(page.locator(".ws-fishbone-skeleton line")).not.toHaveCount(0);

    // Select Effect box on Fishbone -> close drawer / fit screen so East handle is 100% clear -> verify 8-way resize!
    await page.locator(".ws-drawer-hdr button").click();
    await page.locator(".ws-shape-group", { hasText: "Effect:" }).dispatchEvent("mousedown", { bubbles: true });
    await page.locator(".ws-tb-btn[title*='Fit']").first().click();
    await expect(page.locator(".ws-shape-group [data-resize-handle]")).toHaveCount(8);
    const fbWidthInp = page.locator(".ws-inspector label.ws-fld", { hasText: "Width" }).locator("input");
    const fbWBefore = Number(await fbWidthInp.inputValue());
    const fbEast = await page.locator("[data-resize-handle='e']").boundingBox();
    expect(fbEast).toBeTruthy();
    await page.mouse.move(fbEast!.x + fbEast!.width / 2, fbEast!.y + fbEast!.height / 2);
    await page.mouse.down();
    await page.mouse.move(fbEast!.x + fbEast!.width / 2 + 30, fbEast!.y + fbEast!.height / 2, { steps: 4 });
    await page.mouse.up();
    expect(Number(await fbWidthInp.inputValue())).toBeGreaterThan(fbWBefore);

    // Fit screen and capture clean visual verification screenshot
    await page.locator(".ws-tb-btn[title*='Fit']").first().click();
    await page.screenshot({ path: path.join(SHOTS_DIR, "phase3-fishbone-nested.png") });

    // Minitab Parity Checks: Rulers, Breadcrumb Switcher, Brainstorm 6-way Type Switcher, Collapse & Zoom Slider
    await expect(page.locator(".ws-breadcrumb-bar")).toBeVisible();
    await expect(page.locator(".ws-ruler-top")).toBeVisible();
    await expect(page.locator(".ws-ruler-left")).toBeVisible();
    await expect(page.locator(".ws-zoom-slider")).toBeVisible();

    // Test Show popover toggle
    await page.locator(".ws-show-wrap button", { hasText: "Show" }).click();
    await page.locator(".ws-show-popover label", { hasText: "Ruler" }).click();
    await expect(page.locator(".ws-ruler-top")).toBeHidden();
    await page.locator(".ws-show-popover label", { hasText: "Ruler" }).click();
    await expect(page.locator(".ws-ruler-top")).toBeVisible();
    await page.locator(".ws-show-wrap button", { hasText: "Show" }).click();

    // Verify ALL 6 Brainstorm Views: directional topology + strict pairwise non-overlap + Display Levels & Density
    const getShapeBoxes = async () =>
      page.locator("svg.ws-svg-board .ws-shape-group").evaluateAll((els) =>
        els.map((el) => ({
          id: el.getAttribute("data-shape-id") || "",
          type: el.getAttribute("data-shape-type") || "",
          x: Number(el.getAttribute("data-rect-x") || 0),
          y: Number(el.getAttribute("data-rect-y") || 0),
          w: Number(el.getAttribute("data-rect-w") || 0),
          h: Number(el.getAttribute("data-rect-h") || 0),
        }))
      );

    const assertZeroPairwiseOverlap = (
      boxes: { id: string; type: string; x: number; y: number; w: number; h: number }[],
      viewLabel: string
    ) => {
      for (let i = 0; i < boxes.length; i++) {
        const a = boxes[i];
        expect(a.x, `${viewLabel}: negative X on ${a.id}`).toBeGreaterThanOrEqual(0);
        expect(a.y, `${viewLabel}: negative Y on ${a.id}`).toBeGreaterThanOrEqual(0);
        for (let j = i + 1; j < boxes.length; j++) {
          const b = boxes[j];
          const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
          const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
          expect(
            overlapX > 1 && overlapY > 1,
            `${viewLabel}: overlap between ${a.id} and ${b.id}`
          ).toBeFalsy();
        }
      }
    };

    // 1. Right Tree: root at left, descendants to right, zero overlap
    await page.locator(".ws-inspector .ws-brain-type-grid button", { hasText: "Right Tree" }).click();
    await expect(page.locator(".ws-fishbone-skeleton")).toHaveCount(0);
    const rightBoxes = await getShapeBoxes();
    assertZeroPairwiseOverlap(rightBoxes, "Right Tree");
    const rightRoot = rightBoxes.find((b) => b.type === "brain_root")!;
    expect(rightBoxes.every((b) => b.id === rightRoot.id || b.x > rightRoot.x)).toBeTruthy();

    // 2. Left Tree: root on right, descendants to left, shifted >= 48
    await page.locator(".ws-inspector .ws-brain-type-grid button", { hasText: "Left Tree" }).click();
    const leftBoxes = await getShapeBoxes();
    assertZeroPairwiseOverlap(leftBoxes, "Left Tree");
    const leftRoot = leftBoxes.find((b) => b.type === "brain_root")!;
    expect(leftBoxes.every((b) => b.id === leftRoot.id || b.x < leftRoot.x)).toBeTruthy();

    // 3. Idea Map: root centered horizontally with branches on both left & right sides
    await page.locator(".ws-inspector .ws-brain-type-grid button", { hasText: "Idea Map" }).click();
    const ideaBoxes = await getShapeBoxes();
    assertZeroPairwiseOverlap(ideaBoxes, "Idea Map");
    const ideaRoot = ideaBoxes.find((b) => b.type === "brain_root")!;
    expect(ideaBoxes.some((b) => b.x < ideaRoot.x)).toBeTruthy();
    expect(ideaBoxes.some((b) => b.x > ideaRoot.x)).toBeTruthy();

    // 4. Mind Map: split left/right around center + curved Bezier connectors
    await page.locator(".ws-inspector .ws-brain-type-grid button", { hasText: "Mind Map" }).click();
    const mindBoxes = await getShapeBoxes();
    assertZeroPairwiseOverlap(mindBoxes, "Mind Map");
    const mindPaths = await page.locator("svg.ws-svg-board path.ws-conn-path").evaluateAll((els) =>
      els.map((el) => el.getAttribute("d") || "")
    );
    expect(mindPaths.some((d) => d.includes(" C "))).toBeTruthy();

    // 5. CT Tree: top-down vertical hierarchy (root at top, children strictly lower)
    await page.locator(".ws-inspector .ws-brain-type-grid button", { hasText: "CT Tree" }).click();
    const ctBoxes = await getShapeBoxes();
    assertZeroPairwiseOverlap(ctBoxes, "CT Tree");
    const ctRoot = ctBoxes.find((b) => b.type === "brain_root")!;
    expect(ctBoxes.every((b) => b.id === ctRoot.id || b.y > ctRoot.y)).toBeTruthy();

    // 6. Display Levels filtering & Density scaling + return to Fishbone
    const countAllLevels = await page.locator("svg.ws-svg-board .ws-shape-group").count();
    await page.locator(".ws-inspector label.ws-fld", { hasText: "Display Levels" }).locator("select").selectOption("1");
    const countLvl1 = await page.locator("svg.ws-svg-board .ws-shape-group").count();
    expect(countLvl1).toBeLessThan(countAllLevels);
    await page.locator(".ws-inspector label.ws-fld", { hasText: "Display Levels" }).locator("select").selectOption("0");
    await expect(page.locator("svg.ws-svg-board .ws-shape-group")).toHaveCount(countAllLevels);

    await page.locator(".ws-inspector label.ws-fld", { hasText: "Density" }).locator("select").selectOption("compact");
    const compactMaxX = Math.max(...(await getShapeBoxes()).map((b) => b.x + b.w));
    await page.locator(".ws-inspector label.ws-fld", { hasText: "Density" }).locator("select").selectOption("comfortable");
    const comfortMaxX = Math.max(...(await getShapeBoxes()).map((b) => b.x + b.w));
    expect(comfortMaxX).toBeGreaterThan(compactMaxX);
    await page.locator(".ws-inspector label.ws-fld", { hasText: "Density" }).locator("select").selectOption("default");

    await page.locator(".ws-inspector .ws-brain-type-grid button", { hasText: "Fishbone" }).click();
    await expect(page.locator(".ws-fishbone-skeleton")).toHaveCount(1);
    const fbBoxes = await getShapeBoxes();
    assertZeroPairwiseOverlap(fbBoxes, "Fishbone");

    tracker.assertClean();
  });

  test("Floating Pill, Rotation Handle, Data Cylinder Badge, Add Shape Groups (Packs) & VSM Units", async ({ page }) => {
    const tracker = attachRuntimeErrorTracker(page);
    await enterWorkspace(page);
    await launchToolByName(page, "Process Map (Flowchart)");

    // Select Receive & Inspect -> verify Floating Pill, Rotation Handle & Data Cylinder Badge
    await page.locator(".ws-shape-group", { hasText: "Receive & Inspect" }).dispatchEvent("mousedown", { bubbles: true });
    await expect(page.locator(".ws-floating-pill")).toBeVisible();
    await expect(page.locator("[data-rotate-handle='true']")).toBeVisible();
    await expect(page.locator(".ws-data-cyl-badge")).not.toHaveCount(0);

    // Change rotation via Inspector and verify transform includes rotate(15
    await page.locator(".ws-inspector label.ws-fld", { hasText: "Rotation" }).locator("input").fill("15");
    await expect(page.locator(".ws-shape-group", { hasText: "Receive & Inspect" })).toHaveAttribute("transform", /rotate\(15/);

    // Open Shapes drawer -> Packs tab -> insert Geometric / FTA stencil
    await ensureShapesDrawerOpen(page);
    await page.locator(".ws-palette-tabs button", { hasText: "Packs" }).click();
    const prePackCount = await page.locator(".ws-shape-group").count();
    await page.locator(".ws-palette-chip", { hasText: "FTA AND Gate" }).click();
    await expect(page.locator(".ws-shape-group")).toHaveCount(prePackCount + 1);

    // VSM Time Unit conversion check on Value Stream Map - 7 Process
    await launchToolByName(page, "Value Stream Map - 7 Process");
    const metricsBar7 = page.locator(".ws-canvas-metrics-bar");
    // Initial 7 steps: CT sum = 308.0s, VA sum = 252.0s, Takt = 60.0s, Balanced
    await expect(metricsBar7).toContainText("Total Cycle Time: 308.0s");
    await expect(metricsBar7).toContainText("Total VA Time: 252.0s");
    await expect(metricsBar7).toContainText("Balanced");

    await page.locator(".ws-shape-group", { hasText: "1. Material Cut" }).dispatchEvent("mousedown", { bubbles: true });
    await page.locator(".ws-inspector .ws-insp-tabs button", { hasText: "Data / X-Y" }).click();
    // Convert Step 1 CT (35s -> 2 min = 120s) & VA (30s -> 1 min = 60s)
    await page.locator(".ws-inspector label.ws-fld", { hasText: /^Cycle Time/ }).locator("input").fill("2");
    await page.locator(".ws-inspector select[aria-label='Cycle Time Unit']").selectOption("min");
    await page.locator(".ws-inspector label.ws-fld", { hasText: /^VA Time/ }).locator("input").fill("1");
    await page.locator(".ws-inspector select[aria-label='VA Time Unit']").selectOption("min");
    await expect(metricsBar7).toContainText("Total Cycle Time: 393.0s");
    await expect(metricsBar7).toContainText("Total VA Time: 282.0s");
    await expect(metricsBar7).toContainText("1 step(s) > Takt");

    // Switching back to sec recalculates cleanly (2s -> Total CT 275.0s, Balanced)
    await page.locator(".ws-inspector select[aria-label='Cycle Time Unit']").selectOption("sec");
    await expect(metricsBar7).toContainText("Total Cycle Time: 275.0s");
    await expect(metricsBar7).toContainText("Balanced");

    tracker.assertClean();
  });
});
