import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const comparison = page => page.getByRole('status').filter({ hasText: /REFERENCE|CLAMP/ });

test('steps, selects a signal, clamps a branch, then restores the baseline', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Tick 0 / 6', { exact: true })).toBeVisible();
  await expect(button(page, 'Pause')).toBeDisabled();
  await button(page, 'Step').click();
  await expect(page.getByText('Tick 1 / 6', { exact: true })).toBeVisible();
  await expect(page.getByText('follow → follow', { exact: true })).toBeVisible();
  await expect(page.getByText('ReLU(0 + 4 − 3) = 1', { exact: true })).toBeVisible();
  await page.getByRole('combobox', { name: 'Signal' }).selectOption('hasNext_excess');
  await expect(page.getByText('ReLU(-1 + 4) = 3', { exact: true })).toBeVisible();
  await page.getByRole('combobox', { name: 'Signal' }).selectOption('hasNext');
  await button(page, 'Clamp to zero & replay').click();
  await expect(comparison(page)).toContainText('Next instruction: follow → Halt');
  await expect(comparison(page)).toContainText('RAM writes unchanged');
  await expect(page.getByText('Clamped output: 0', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Session state after tick 1' })).toContainText('1 · 0 · 0 · 0 · 0 · 0 · 0 · 0');
  await button(page, 'Reset').click();
  await expect(page.getByText('Tick 0 / 6', { exact: true })).toBeVisible();
  await button(page, 'Run').click();
  const finalState = page.getByRole('region', { name: 'Session state after tick 3' });
  await expect(finalState).toContainText('1 · 4 · 2 · 0 · 0 · 0 · 0 · 0');
  await page.getByRole('combobox', { name: 'History' }).selectOption('1');
  await expect(page.getByText('follow → follow', { exact: true })).toBeVisible();
  await expect(finalState).toContainText('1 · 4 · 2 · 0 · 0 · 0 · 0 · 0');
});

test('keeps pause, budget, invalid and reference mismatch distinct', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Pointer cycle').click();
  await button(page, 'Run').click();
  await expect(page.getByText('Running', { exact: true })).toBeVisible();
  await button(page, 'Pause').click();
  const at = page.getByText(/^Tick \d+ \/ 6$/);
  const pausedAt = Number((await at.textContent()).match(/\d+/)[0]);
  // Cross two real clock periods: a one-time DOM assertion would miss an uncleared timer.
  await page.waitForTimeout(750);
  await expect(at).toHaveText(`Tick ${pausedAt} / 6`);
  await button(page, 'Step').click();
  await expect(at).toHaveText(`Tick ${pausedAt + 1} / 6`);
  await button(page, 'Run').click();
  await expect(page.getByText('Budget reached', { exact: true })).toBeVisible();
  await expect(at).toHaveText('Tick 6 / 6');
  await expect(page.getByRole('region', { name: 'Session state after tick 6' })).toContainText('1 · 4 · 2 · 1 · 4 · 2');

  await button(page, 'Invalid pointer').click();
  await button(page, 'Step').click();
  await expect(page.getByText('Invalid', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Tick trace' })).toContainText('address 7 is outside [0, 4]. No changes committed.');
  await expect(page.getByRole('region', { name: 'Session state after tick 1' })).toContainText('0 · 0 · 0 · 0 · 0 · 0 · 0 · 0');

  await button(page, 'Shortest-path relaxation').click();
  await button(page, 'Step').click();
  await expect(comparison(page)).toContainText('RAM write 2: predecessor[1] ← 2 → predecessor[1] ← 0');
  await expect(page.getByRole('region', { name: 'Tick trace' })).toContainText('12 → 6');
});

test('runs the installed browser entry and matches Node traces from that tarball', async ({ page }) => {
  await page.goto('http://127.0.0.1:4174/');
  await expect(page.getByRole('region', { name: 'Session state after tick 0' })).toContainText('count');
  await button(page, 'Step').click();
  await expect(page.getByText('Halted', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Tick trace' })).toContainText('2 → 3');
  const browser = await page.evaluate(async () => (await import(new URL('trace.mjs', location.href).href)).traces());
  const node = JSON.parse(readFileSync(new URL('../test-site/consumer/node-traces.json', import.meta.url), 'utf8'));
  expect(browser).toEqual(node);
});
