import { defineConfig } from '@playwright/test';

const sitePort = Number(process.env.PLAYWRIGHT_SITE_PORT ?? 4173);
const consumerPort = Number(process.env.PLAYWRIGHT_CONSUMER_PORT ?? 4174);

export default defineConfig({
  testDir: './e2e',
  retries: 0,
  use: { baseURL: `http://127.0.0.1:${sitePort}`, trace: 'retain-on-failure' },
  projects: (/** @type {const} */ (['chromium', 'firefox', 'webkit'])).map(browserName => ({ name: browserName, use: { browserName } })),
  webServer: [
    {
      command: `python3 -m http.server ${sitePort} --bind 127.0.0.1 --directory site`,
      url: `http://127.0.0.1:${sitePort}/index.html`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `python3 -m http.server ${consumerPort} --bind 127.0.0.1 --directory test-site/consumer`,
      url: `http://127.0.0.1:${consumerPort}/index.html`,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
