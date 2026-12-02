import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const consumerPort = Number(process.env.PLAYWRIGHT_CONSUMER_PORT ?? 4174);
// Everything here runs against the packed and installed package, served from test-site/consumer.
const consumerURL = `http://127.0.0.1:${consumerPort}/`;
const panelURL = example => `${consumerURL}panel.html?example=${example}`;
const button = (page, name) => page.getByRole('button', { name, exact: true });
const comparison = page => page.getByRole('status').filter({ hasText: /REFERENCE|CLAMP/ });

test('the example panel steps, selects a signal, clamps a branch, clears clamp, and runs to end', async ({ page }) => {
  await page.goto(panelURL('chase'));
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

test('the example panel keeps pause, budget, invalid and reference mismatch distinct', async ({ page }) => {
  await page.goto(panelURL('cycle'));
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

  await page.goto(panelURL('invalid'));
  await button(page, 'Step').click();
  await expect(page.getByText('Invalid', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Tick trace' })).toContainText('address 7 is outside [0, 4]. No changes committed.');
  await expect(page.getByRole('region', { name: 'Session state after tick 1' })).toContainText('0 · 0 · 0 · 0 · 0 · 0 · 0 · 0');

  await page.goto(panelURL('relax'));
  await button(page, 'Step').click();
  await expect(comparison(page)).toContainText('RAM write 2: predecessor[1] ← 2 → predecessor[1] ← 0');
  await expect(page.getByRole('region', { name: 'Tick trace' })).toContainText('12 → 6');
});

test('the example panel expands RAM banks past 16 cells', async ({ page }) => {
  const load = {
    machine: {
      version: 1,
      entry: 'noop',
      registers: {},
      banks: { big: { min: 0, max: 30, size: 20 } },
      instructions: { noop: { gates: [], next: null } },
    },
    initial: { instruction: 'noop', registers: {}, ram: { big: Array.from({ length: 20 }, (_, i) => i) } },
    limit: 2,
  };
  await page.goto(`${consumerURL}panel.html?load=${encodeURIComponent(JSON.stringify(load))}`);
  const stateRegion = page.getByRole('region', { name: 'Session state after tick 0' });
  await expect(stateRegion).toContainText('… (20 cells)');
  await expect(stateRegion).not.toContainText('19');
  await button(page, 'Show all (20)').click();
  await expect(stateRegion).toContainText('16 · 17 · 18 · 19');
  await button(page, 'Show first 16').click();
  await expect(stateRegion).toContainText('… (20 cells)');
});

test("the Draw guide's circle moves along a run, holds a gate, and says what that changed", async ({ page }) => {
  // circle.mjs and circle.css are the guide's own code blocks, drawn from inspect() of the installed tarball.
  await page.goto(`${consumerURL}circle.html?example=chase`);
  const said = page.getByRole('status');
  const ticks = page.getByRole('button', { name: /^Tick \d+$/ });
  const gates = page.getByRole('button', { name: /, output \d+$/ });
  const registers = page.locator('#circle pre');
  await expect(said).toHaveText('Tick 0 of 3. The run ends in halt.');
  await expect(ticks).toHaveCount(4);
  await expect(gates).toHaveCount(0);
  await expect(registers).toHaveText('position 1 cursor 0');

  await button(page, 'Tick 1').click();
  await expect(page.getByRole('button', { name: 'Tick 1', exact: true, pressed: true })).toBeFocused();
  await expect(gates).toHaveCount(5);
  await expect(button(page, 'hasNext_difference, output 4')).toBeVisible();
  await expect(button(page, 'hasNext_excess, output 3')).toBeVisible();
  await expect(registers).toHaveText('position 4 cursor 1');
  const place = await button(page, 'Tick 1').boundingBox();

  // Holding the gate that picks the branch ends the run two ticks early. The tick being looked at keeps its place.
  await button(page, 'hasNext, output 1').click();
  await expect(said).toHaveText('hasNext is held at zero on tick 1. Next instruction: follow → Halt.');
  await expect(page.getByRole('button', { name: 'hasNext, output 0', exact: true, pressed: true })).toBeFocused();
  await expect(ticks).toHaveCount(2);
  await expect(registers).toHaveText('position 4 cursor 1');
  expect(await button(page, 'Tick 1').boundingBox()).toEqual(place);

  // Holding another gate replaces the hold: the run is three ticks again, and a register is what differs.
  // The cursor was 0 and is set to 0, so the held tick does not change it.
  await button(page, 'increment, output 1').click();
  await expect(said).toHaveText('increment is held at zero on tick 1. Register cursor: 1 → Unchanged.');
  await expect(page.getByRole('button', { name: 'hasNext, output 1', exact: true, pressed: false })).toBeVisible();
  await expect(ticks).toHaveCount(4);
  await expect(registers).toHaveText('position 4 cursor 0');

  // A gate that already let nothing through changes nothing when held.
  await button(page, 'zero, output 0').click();
  await expect(said).toHaveText('zero is held at zero on tick 1. Nothing changed.');

  // Pressing the held gate releases it, and the last tick shows the state the original run ended in.
  await button(page, 'zero, output 0').click();
  await expect(said).toHaveText('Tick 1 of 3. The run ends in halt.');
  await button(page, 'Tick 3').press('Enter');
  await expect(said).toHaveText('Tick 3 of 3. The run ends in halt.');
  await expect(registers).toHaveText('position 0 cursor 3');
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
