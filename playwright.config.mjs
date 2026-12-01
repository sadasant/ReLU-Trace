import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  retries: 0,
  use: { baseURL: 'http://127.0.0.1:4173', trace: 'retain-on-failure' },
  projects: ['chromium', 'firefox', 'webkit'].map(browserName => ({ name: browserName, use: { browserName } })),
  webServer: [
    { command: 'python3 -m http.server 4173 --bind 127.0.0.1 --directory site', url: 'http://127.0.0.1:4173/index.html' },
    { command: 'python3 -m http.server 4174 --bind 127.0.0.1 --directory test-site/consumer', url: 'http://127.0.0.1:4174/index.html' },
  ],
});
