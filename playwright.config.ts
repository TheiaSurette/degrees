import { defineConfig, devices } from "@playwright/test";
const previewUrl = "http://127.0.0.1:4173";
export default defineConfig({
  testDir: "tests",
  use: { baseURL: previewUrl },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command:
      "pnpm build && pnpm exec vite preview --host 127.0.0.1 --port 4173 --strictPort",
    url: previewUrl,
    env: {
      // Enable the member UI without connecting browser tests to a deployment.
      VITE_CONVEX_URL: previewUrl,
      VITE_CONVEX_SITE_URL: previewUrl,
    },
    reuseExistingServer: false,
  },
});
