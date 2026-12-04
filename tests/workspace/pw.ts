import { test, expect, type Page, type Locator, type Download } from "../../frontend/node_modules/@playwright/test";

export { test, expect, type Page, type Locator, type Download };

export interface RuntimeErrorTracker {
  consoleErrors: string[];
  pageErrors: string[];
  httpErrors: string[];
  assertClean: () => void;
}

export function attachRuntimeErrorTracker(page: Page): RuntimeErrorTracker {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const httpErrors: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(String(err));
  });
  page.on("response", (res) => {
    if (res.status() >= 400) {
      httpErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  return {
    consoleErrors,
    pageErrors,
    httpErrors,
    assertClean() {
      expect(consoleErrors, `Unexpected console.error: ${consoleErrors.join(" | ")}`).toEqual([]);
      expect(pageErrors, `Unexpected pageerror: ${pageErrors.join(" | ")}`).toEqual([]);
      expect(httpErrors, `Unexpected HTTP >= 400: ${httpErrors.join(" | ")}`).toEqual([]);
    },
  };
}

export async function enterWorkspace(page: Page): Promise<void> {
  await page.goto("/", { waitUntil: "networkidle" });
  const wsTab = page.locator(".ws-mode-switch button", { hasText: "Workspace" });
  await expect(wsTab).toBeVisible();
  await wsTab.click();
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".ws-root")).toBeVisible();
  await expect(page.locator(".ws-blank-canvas")).toBeVisible();
  await expect(page.locator(".menu-bar .menu-trigger")).toHaveText([
    "File",
    "Edit",
    "Insert",
    "Project",
    "Tools",
    "View",
    "Help",
  ]);
}

export async function enterDmaicWorkspace(page: Page): Promise<void> {
  await enterWorkspace(page);
  await page.locator(".ws-blank-roadmaps button", { hasText: /^DMAIC$/ }).click();
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".ws-canvas-shell")).toBeVisible();
  await expect(page.locator(".ws-explorer")).toBeVisible();
}

export async function ensureShapesDrawerOpen(page: Page): Promise<void> {
  const palette = page.locator(".ws-palette");
  if (!(await palette.isVisible())) {
    await page.locator(".ws-canvas-toolbar button", { hasText: "Shapes" }).click();
    await expect(palette).toBeVisible();
  }
}

export async function openBackstage(page: Page): Promise<void> {
  await page.locator(".ws-top-actions .ws-btn-accent").click();
  await expect(page.locator(".ws-new-modal")).toBeVisible();
}

export async function assertActiveWorkbenchNonEmpty(page: Page): Promise<"diagram" | "form" | "monte_carlo"> {
  const canvas = page.locator(".ws-stage .ws-canvas-shell");
  const form = page.locator(".ws-stage .ws-form-page");
  const mc = page.locator(".ws-stage .ws-mc-page");

  await expect(canvas.or(form).or(mc)).toBeVisible();

  if (await canvas.isVisible()) {
    await expect(canvas.locator("svg.ws-svg-board")).toBeVisible();
    const text = (await canvas.locator(".ws-canvas-metrics-bar").innerText()).trim();
    expect(text.length).toBeGreaterThan(0);
    return "diagram";
  }
  if (await mc.isVisible()) {
    await expect(mc.locator(".ws-form-title-input")).toBeVisible();
    expect(await mc.locator("button", { hasText: "Run Simulation" }).isVisible()).toBeTruthy();
    return "monte_carlo";
  }
  await expect(form.locator(".ws-form-title-input")).toBeVisible();
  const titleVal = await form.locator(".ws-form-title-input").inputValue();
  expect(titleVal.trim().length).toBeGreaterThan(0);
  return "form";
}

export async function launchToolByName(page: Page, name: string): Promise<void> {
  await openBackstage(page);
  await page.locator(".ws-new-search-bar input").fill(name);
  await page.locator(".ws-new-modal .ws-tool-tile", { hasText: name }).first().click();
  await expect(page.locator(".ws-new-modal")).toBeHidden();
  await page.waitForLoadState("networkidle");
}
