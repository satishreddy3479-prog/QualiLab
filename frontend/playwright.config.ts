import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "../tests/workspace",
  outputDir: "../tests/workspace/test-results",
  timeout: 180_000,
  expect: {
    timeout: 12_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ["list"],
    ["html", { outputFolder: "../tests/workspace/playwright-report", open: "never" }],
  ],
  use: {
    baseURL: "http://127.0.0.1:8015",
    channel: "chrome",
    headless: true,
    viewport: { width: 1440, height: 900 },
    video: "on",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    acceptDownloads: true,
  },
  webServer: {
    command:
      '"C:\\Users\\Satishreddy Padala\\Downloads\\qualilab-desktop\\.venv\\Scripts\\python.exe" -m uvicorn backend.api:app --host 127.0.0.1 --port 8015',
    cwd: "..",
    url: "http://127.0.0.1:8015/api/health",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
