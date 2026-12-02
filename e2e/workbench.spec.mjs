import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const consumerPort = Number(process.env.PLAYWRIGHT_CONSUMER_PORT ?? 4174);
const consumerURL = `http://127.0.0.1:${consumerPort}/`;
const button = (page, name) => page.getByRole('button', { name, exact: true });
const comparison = page => page.getByRole('status').filter({ hasText: /REFERENCE|CLAMP/ });

test('steps, selects a signal, clamps a branch, clears clamp, and runs to end', async ({ page }) => {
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

  // Clear clamp returns to the baseline at tick 1 without resetting to tick 0.
  await button(page, 'Clear clamp').click();
  await expect(page.getByText('Tick 1 / 6', { exact: true })).toBeVisible();
  await expect(page.getByText('follow → follow', { exact: true })).toBeVisible();
  await expect(page.getByText('Signal output: 1', { exact: true })).toBeVisible();
  await expect(button(page, 'Clamp to zero & replay')).toBeEnabled();

  await button(page, 'Reset').click();
  await expect(page.getByText('Tick 0 / 6', { exact: true })).toBeVisible();
  await button(page, 'Run to end').click();
  const finalState = page.getByRole('region', { name: 'Session state after tick 3' });
  await expect(page.getByText('Halted', { exact: true })).toBeVisible();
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

test('loads custom JSON with inline validation errors and expands RAM banks past 16 cells', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Custom JSON').click();
  const editor = page.locator('#custom-json');
  await expect(editor).toBeVisible();

  // Invalid unknown key is reported inline with its path.
  await editor.fill(JSON.stringify({
    machine: {
      version: 1,
      entry: 'a',
      registers: { x: { min: 0, max: 1 } },
      banks: {},
      instructions: { a: { gates: [], next: null, write: [] } },
    },
    initial: { instruction: 'a', registers: { x: 0 }, ram: {} },
    limit: 4,
  }));
  await button(page, 'Load machine').click();
  await expect(page.getByRole('alert')).toContainText('instructions.a: unexpected property write');

  // Valid custom machine with 20 RAM cells expands beyond the 16-cell preview.
  const cells = Array.from({ length: 20 }, (_, i) => i);
  await editor.fill(JSON.stringify({
    machine: {
      version: 1,
      entry: 'noop',
      registers: {},
      banks: { big: { min: 0, max: 30, size: 20 } },
      instructions: { noop: { gates: [], next: null } },
    },
    initial: { instruction: 'noop', registers: {}, ram: { big: cells } },
    limit: 2,
  }));
  await button(page, 'Load machine').click();
  await expect(page.getByRole('alert')).toBeHidden();
  const stateRegion = page.getByRole('region', { name: 'Session state after tick 0' });
  await expect(stateRegion).toContainText('… (20 cells)');
  await expect(stateRegion).not.toContainText('19');
  await button(page, 'Show all (20)').click();
  await expect(stateRegion).toContainText('16 · 17 · 18 · 19');
  await button(page, 'Show first 16').click();
  await expect(stateRegion).toContainText('… (20 cells)');
});

test('runs the installed package in a browser: the guide view, the example panel, and Node trace parity', async ({ page }) => {
  await page.goto(consumerURL);

  // The Integrate guide's view, compiled from its snippet and drawn from inspect() of the installed tarball.
  const guide = page.locator('#debugger');
  await expect(guide).toContainText('After tick 0: {"count":2}');
  await button(page, 'Next tick').click();
  await expect(guide).toContainText('After tick 1: {"count":3}');
  await expect(button(page, 'Ended: halt')).toBeDisabled();

  // The example panel, copied next to the page, against the same installed tarball.
  await expect(page.getByRole('region', { name: 'Session state after tick 0' })).toContainText('count');

  // Narrow 360px container should not introduce horizontal scroll overflow.
  const overflow = await page.evaluate(() => {
    const el = document.querySelector('#panel');
    return el.scrollWidth > el.clientWidth;
  });
  expect(overflow).toBe(false);

  await button(page, 'Step').click();
  await expect(page.getByText('Halted', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Tick trace' })).toContainText('2 → 3');

  // Clamping a machine with no RAM writes must not claim "RAM writes unchanged".
  await button(page, 'Clamp to zero & replay').click();
  await expect(comparison(page)).toContainText('Register count: 3 → 0');
  await expect(comparison(page)).not.toContainText('RAM writes unchanged');

  // Verify reference error styling, lifecycle hooks, and unmount stopping a running clock.
  const harness = await page.evaluate(async () => {
    const { mountInspector } = await import(new URL('inspector-panel.mjs', location.href).href);
    const { defineMachine, relu } = await import('relu-trace');
    const machine = defineMachine({ n: { min: 0, max: 10 } }, {}, {
      loop: { inputs: { n: 'n' }, gates: [relu('inc', 1, { n: 1 })], set: { n: 'inc' }, next: 'loop' },
    }, 'loop');
    const initial = { instruction: 'loop', registers: { n: 0 }, ram: {} };

    const container = document.createElement('div');
    document.body.append(container);
    let ticks = 0;
    const statuses = [];
    const unmount = mountInspector(container, {
      machine,
      initial,
      limit: 5,
      reference() { throw new Error('bad reference'); },
      onTick() { ticks += 1; },
      onStatusChange(status) { statuses.push(status); },
    });

    const shadow = container.firstElementChild.shadowRoot;
    const findBtn = name => [...shadow.querySelectorAll('button')].find(b => b.textContent === name);
    findBtn('Step').click();
    const banner = shadow.querySelector('.comparison');
    const errorKind = banner.dataset.kind;
    const errorText = banner.textContent;

    // Start fast timer, unmount immediately, and ensure no ticks fire after unmount.
    shadow.querySelector('select').value = '20';
    shadow.querySelector('select').dispatchEvent(new Event('change'));
    findBtn('Run').click();
    const ticksBeforeUnmount = ticks;
    unmount();
    await new Promise(resolve => setTimeout(resolve, 100));
    const ticksAfterUnmount = ticks;
    container.remove();

    return { errorKind, errorText, ticksBeforeUnmount, ticksAfterUnmount, statuses };
  });

  expect(harness.errorKind).toBe('error');
  expect(harness.errorText).toContain('Reference failed: bad reference');
  expect(harness.ticksBeforeUnmount).toBe(1);
  expect(harness.ticksAfterUnmount).toBe(1);

  const browser = await page.evaluate(async () => (await import(new URL('trace.mjs', location.href).href)).traces());
  const node = JSON.parse(readFileSync(new URL('../test-site/consumer/node-traces.json', import.meta.url), 'utf8'));
  expect(browser).toEqual(node);
});

test('reads --relu-* theme tokens set on the container', async ({ page }) => {
  await page.goto(consumerURL);
  const inspector = page.getByRole('region', { name: 'ReLU Trace inspector' });
  await expect(inspector).toHaveCSS('background-color', 'rgb(19, 24, 21)');
  await page.locator('#panel').evaluate(node => node.style.setProperty('--relu-bg', 'rgb(1, 2, 3)'));
  await expect(inspector).toHaveCSS('background-color', 'rgb(1, 2, 3)');
});

test('the playground never scrolls sideways, from a small phone to a desktop', async ({ page }) => {
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    for (const name of ['Pointer chase', 'Shortest-path relaxation', 'Invalid pointer', 'Custom JSON']) {
      await button(page, name).click();
      if (name !== 'Custom JSON') await button(page, 'Step').click();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${name} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});
