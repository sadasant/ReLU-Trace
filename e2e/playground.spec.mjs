import { expect, test } from '@playwright/test';

const button = (page, name) => page.getByRole('button', { name, exact: true });
/** The line that says what the last action changed. */
const margin = page => page.getByRole('status');
const heading = (page, name) => page.getByRole('heading', { name, exact: true });
const cells = (page, bank) => page.getByRole('list', { name: bank, exact: true }).getByRole('listitem');
/** What can be pressed on the drawing itself. */
const drawn = page => page.locator('#stage').getByRole('button');
/** The tutorial's way forward: "next", "skip" while a sentence asks for a press, or the hand-over at the end. */
const onward = page => page.getByRole('group', { name: 'Tutorial' }).getByRole('button').last();
const sideways = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Walking is animated and the page is redrawn on arrival, so wait until the map says we are there. */
async function walkTo(page, name) {
  await page.getByRole('button', { name: new RegExp(`^Walk to ${name}:`) }).click();
  await expect(page.getByRole('button', { name: new RegExp(`^${name}:.* You are here\\.$`) })).toBeVisible();
}

test('one gate: dragging the sum across zero is what moves the tutorial on', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Go to the playground' }).click();
  await expect(page.locator('#playground')).toBeFocused();
  // The arrow lands on the whole notebook page, down to its last button.
  await expect(page.locator('#table')).toBeInViewport({ ratio: 1 });
  await expect(heading(page, 'One ReLU')).toBeVisible();
  await expect(margin(page)).toHaveText('x is 5. ReLU(−3 + 5) = 2: 2 is above zero and passes through.');

  const x = page.getByRole('slider', { name: 'x' });
  await x.press('ArrowLeft');
  await expect(page.getByText('The sum runs along the bottom.')).toBeVisible();
  // A sum of exactly zero is not below zero, so the sentence waits.
  await x.press('ArrowLeft');
  await expect(margin(page)).toHaveText('x is 3. ReLU(−3 + 3) = 0: 0 is not above zero, so 0 comes out.');
  await expect(page.getByText('The sum runs along the bottom.')).toBeVisible();
  await x.press('ArrowLeft');
  await expect(page.getByText('Below zero, nothing comes out.')).toBeVisible();
  await expect(margin(page)).toHaveText('x is 2. ReLU(−3 + 2) = 0: −1 is not above zero, so 0 comes out.');
  await expect(x).toBeFocused();
  await x.press('ArrowRight');
  await x.press('ArrowRight');
  await expect(page.getByText('Above zero, the sum passes through unchanged.')).toBeVisible();
  await expect(x).toHaveAttribute('aria-valuetext', 'x is 4, the output is 1');

  // Skipping a drag still shows what its sentence is about: back puts the dot below zero, skip puts it above.
  await button(page, 'back').click();
  await expect(page.getByText('Below zero, nothing comes out.')).toBeVisible();
  await expect(x).toHaveAttribute('aria-valuetext', 'x is 1, the output is 0');
  await button(page, 'skip').click();
  await expect(x).toHaveAttribute('aria-valuetext', 'x is 5, the output is 2');

  await button(page, 'next').click();
  await button(page, 'walk on to Pointer chase').click();
  await expect(heading(page, 'Pointer chase')).toBeVisible();
  // A place whose tutorial has been read to its end keeps a mark on the map.
  await expect(page.getByRole('button', { name: 'Walk to One ReLU: one gate, finished' })).toBeVisible();
});

test('a walk can be followed by another in the instant the map says you are there', async ({ page }) => {
  await page.goto('/');
  await walkTo(page, 'Pointer chase');
  await walkTo(page, 'Shortest-path relaxation');
  await expect(heading(page, 'Shortest-path relaxation')).toBeVisible();
  await walkTo(page, 'One ReLU');
  await walkTo(page, 'Pointer chase');
  await expect(heading(page, 'Pointer chase')).toBeVisible();
  // The page that was overtaken left nothing behind: one page, drawn, at its own height.
  await expect(page.getByText('The middle is the machine’s memory')).toBeVisible();
  await expect(page.locator('#table')).not.toHaveClass(/leaving|arriving/);
  await expect(page.locator('#table')).toHaveAttribute('style', '');
});

test('a branch: the reader guesses the hop, picks the gate, holds it, and is then set a task', async ({ page }) => {
  await page.goto('/');
  await walkTo(page, 'Pointer chase');
  await expect(page.getByText('The middle is the machine’s memory')).toBeVisible();
  // Until a sentence asks for a press, nothing on the drawing can be pressed.
  await expect(drawn(page)).toHaveCount(0);
  await button(page, 'next').click();
  await button(page, 'next').click();

  // A guess. A wrong one is answered and may be tried again.
  await expect(page.getByText('Where does it hop?')).toBeVisible();
  await expect(drawn(page)).toHaveCount(5);
  await button(page, 'Cell 2').click();
  await expect(margin(page)).toHaveText('Not cell 2. The machine is on cell 1, and cell 1 holds a 4.');
  await button(page, 'Cell 4').click();
  await expect(page.getByText('One tick. It read cell 1, found a 4, and hopped to cell 4.')).toBeVisible();
  await expect(margin(page)).toHaveText('Tick 1: position 1 → 4, cursor 0 → 1, visits[0] ← 1.');
  await button(page, 'next').click();
  await button(page, 'next').click();

  // The sentence about the gates asks for one of them, and only that one can be pressed.
  await expect(drawn(page)).toHaveCount(1);
  await button(page, 'hasNext, output 1').click();
  await expect(page.getByText('hasNext ReLU(0 + 4 − 3) = 1')).toBeVisible();
  await expect(page.getByRole('list', { name: 'What hasNext adds up' }).getByRole('listitem')).toHaveText([
    '+ 0bias',
    '+ 4hasNext_difference',
    '− 3hasNext_excess3 × −1',
  ]);
  await button(page, 'next').click();

  // Pressing the picked gate holds it at zero.
  await button(page, 'hasNext, output 1').click();
  await expect(margin(page)).toHaveText('hasNext is held at 0. Next instruction: follow → Halt. The run is now 1 tick, halted; it was 3.');
  await expect(page.getByRole('img', { name: 'The original run has 3 ticks and halted. The held run has 1 and halted.' })).toBeVisible();
  await button(page, 'next').click();

  // The write is the same in both runs, and the visit log is the only bank shown.
  await expect(cells(page, 'visits, original run')).toHaveText(['1', '0', '0', '0', '0', '0', '0', '0']);
  await expect(cells(page, 'visits, held run')).toHaveText(['1', '0', '0', '0', '0', '0', '0', '0']);
  await expect(page.getByRole('list', { name: /pointers/ })).toHaveCount(0);
  await button(page, 'hasNext, output 0, held at 0').click();
  // Released, the original run is played to its end, a tick a second.
  await expect(margin(page)).toHaveText('Released. The run is the original one again.');
  await expect(margin(page)).toHaveText('Tick 3: position 2 → 0, cursor 2 → 3, visits[2] ← 2. The machine halted.');

  // The tutorial ends by closing itself and setting a task, which the page checks.
  await button(page, 'your turn').click();
  await expect(page.getByText('Your turn. Make it halt after two hops.')).toBeVisible();
  await expect(button(page, 'tutorial')).toHaveAttribute('aria-expanded', 'false');
  await button(page, 'Forward one tick').click();
  await button(page, 'hasNext, output 1').click();
  // Held a tick too early: one hop, not two.
  await expect(margin(page)).toContainText('The run is now 1 tick');
  await button(page, 'hasNext, output 0, held at 0').click();
  await button(page, 'Forward one tick').click();
  await button(page, 'hasNext, output 1').click();
  await expect(margin(page)).toHaveText('Two hops, then a halt. You held hasNext on tick 2.');
  await expect(page.getByRole('button', { name: 'Pointer chase: a branch, finished. You are here.' })).toBeVisible();

  await button(page, 'walk on to Relaxation').click();
  await expect(heading(page, 'Shortest-path relaxation')).toBeVisible();
});

test('a wrong write: the reference is held back until its sentence, then pencilled over the cell', async ({ page }) => {
  await page.goto('/');
  await walkTo(page, 'Shortest-path relaxation');
  await button(page, 'Forward one tick').click();
  await expect(margin(page)).toHaveText('Tick 1: distance[1] ← 6, predecessor[1] ← 0. The machine halted.');
  await button(page, 'saved, output 6').click();
  await expect(page.getByText('saved ReLU(0 + 12 − 6) = 6')).toBeVisible();
  await button(page, 'next').click();
  await expect(page.getByText('Now bring in the reference')).toBeVisible();
  await expect(margin(page)).not.toContainText('differs');
  await button(page, 'next').click();
  await expect(margin(page)).toHaveText('Tick 1 differs from the reference. RAM write 2: expected predecessor[1] ← 2, got predecessor[1] ← 0.');
  await expect(cells(page, 'predecessor')).toHaveText(['0', '0', '0']);
  await expect(cells(page, 'predecessor').nth(1)).toHaveAttribute('title', 'The reference expected 2');
  await expect(page.getByText('what the reference expected')).toBeVisible();

  await button(page, 'your turn').click();
  await button(page, 'Forward one tick').click();
  await button(page, 'saved, output 6').click();
  await button(page, 'saved, output 6').click();
  await expect(margin(page)).toHaveText('Nothing was written. Both writes wait on the same gates.');
  await expect(cells(page, 'distance')).toHaveText(['0', '12', '4']);
});

test('your turn puts keyboard focus on the exercise at a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto('/');
  await walkTo(page, 'Shortest-path relaxation');
  for (const name of ['skip', 'skip', 'next', 'next']) await button(page, name).click();

  await button(page, 'your turn').press('Enter');
  await expect(button(page, 'Forward one tick')).toBeFocused();
  await expect(button(page, 'Forward one tick')).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(margin(page)).toContainText('Tick 1 differs from the reference.');
});

test('outside the tutorial the drawing is the control: step, pick a gate, hold it, release it', async ({ page }) => {
  await page.goto('/');
  await walkTo(page, 'Pointer chase');
  await button(page, 'tutorial').click();
  await expect(margin(page)).toContainText('Tutorial closed.');

  await button(page, 'Forward one tick').click();
  await expect(margin(page)).toHaveText('Tick 1: position 1 → 4, cursor 0 → 1, visits[0] ← 1.');
  await button(page, 'hasNext_excess, output 3').click();
  await expect(margin(page)).toHaveText('hasNext_excess: ReLU(−1 + 4) = 3.');
  await button(page, 'hasNext, output 1').click();
  await expect(margin(page)).toHaveText('hasNext: ReLU(0 + 4 − 3) = 1.');
  await button(page, 'hasNext, output 1').click();
  await expect(margin(page)).toHaveText('hasNext is held at 0. Next instruction: follow → Halt. The run is now 1 tick, halted; it was 3.');
  await expect(page.getByText('halted by the hold', { exact: true })).toBeVisible();
  await expect(button(page, 'hasNext, output 0, held at 0')).toHaveAttribute('aria-pressed', 'true');
  await expect(cells(page, 'visits')).toHaveText(['1', '0', '0', '0', '0', '0', '0', '0']);
  await expect(button(page, 'Tick 2')).toHaveCount(0);

  // The written-out control does the same as the gate. Releasing returns to the original run on the same tick.
  await button(page, 'hasNext is held at 0 · release').click();
  await expect(margin(page)).toHaveText('Released. The run is the original one again.');
  await expect(button(page, 'hasNext, output 1')).toBeVisible();

  await button(page, 'Tick 3').click();
  await expect(margin(page)).toHaveText('Tick 3: position 2 → 0, cursor 2 → 3, visits[2] ← 2. The machine halted.');
  await expect(cells(page, 'visits')).toHaveText(['1', '4', '2', '0', '0', '0', '0', '0']);
  await button(page, 'hasNext, output 0').click();
  await expect(margin(page)).toHaveText('hasNext is held at 0. The run does not change.');
  await expect(page.locator('.did').getByText('halted', { exact: true })).toBeVisible();
  await button(page, 'hasNext, output 0, held at 0').click();

  // The drawn controls work from the keyboard and keep focus when the drawing is redrawn.
  await button(page, 'Back one tick').press('Enter');
  await expect(margin(page)).toHaveText('Tick 2: position 4 → 2, cursor 1 → 2, visits[1] ← 4.');
  await expect(button(page, 'Back one tick')).toBeFocused();
});

test('a budget stop and a failed read are told apart, in the tutorial and outside it', async ({ page }) => {
  await page.goto('/');

  await walkTo(page, 'Pointer cycle');
  for (const tick of [1, 2, 3]) {
    await button(page, 'Forward one tick').click();
    await expect(margin(page)).toContainText(`Tick ${tick}:`);
  }
  await button(page, 'Tick 6').click();
  await expect(margin(page)).toHaveText('Tick 6: position 2 → 1, cursor 5 → 6, visits[5] ← 2. Out of ticks: the budget is 6.');
  await button(page, 'next').click();
  // The last sentence is about the next instruction, so that is all the memory shown.
  await expect(page.getByText('the next instruction is still follow')).toBeVisible();
  await expect(page.locator('#stage').getByRole('term')).toHaveText(['next']);
  await expect(page.locator('#stage').getByRole('definition')).toHaveText(['follow']);
  await button(page, 'your turn').click();
  await button(page, 'Tick 6').click();
  await expect(cells(page, 'visits')).toHaveText(['1', '4', '2', '1', '4', '2', '0', '0']);
  await button(page, 'hasNext, output 1').click();
  await expect(margin(page)).toHaveText('It halted. Holding hasNext ends the loop, on whichever tick you choose.');

  await walkTo(page, 'Invalid pointer');
  await button(page, 'Forward one tick').click();
  await expect(margin(page)).toHaveText('Tick 1 failed: RAM pointers address 7 is outside [0, 4]. Nothing was written.');
  await button(page, 'next').click();
  await expect(cells(page, 'visits')).toHaveText(['0', '0', '0', '0', '0', '0', '0', '0']);
});

test('your own machine: JSON errors show by the editor, and a long RAM bank can be opened', async ({ page }) => {
  await page.goto('/');
  await walkTo(page, 'Your own machine');
  const editor = page.getByRole('textbox', { name: 'Machine JSON' });
  await expect(editor).toBeVisible();
  await expect(page.getByRole('link', { name: 'machine format', exact: true })).toBeVisible();

  await editor.fill('{');
  await button(page, 'Load machine').click();
  await expect(page.getByRole('alert')).toContainText('Invalid JSON');

  // An unknown key is reported with its path.
  await editor.fill(
    JSON.stringify({
      machine: {
        version: 1,
        entry: 'a',
        registers: { x: { min: 0, max: 1 } },
        banks: {},
        instructions: { a: { gates: [], next: null, write: [] } },
      },
      initial: { instruction: 'a', registers: { x: 0 }, ram: {} },
      limit: 4,
    }),
  );
  await button(page, 'Load machine').click();
  await expect(page.getByRole('alert')).toContainText('instructions.a: unexpected property write');

  await editor.fill(
    JSON.stringify({
      machine: {
        version: 1,
        entry: 'noop',
        registers: {},
        banks: { big: { min: 0, max: 30, size: 20 } },
        instructions: { noop: { gates: [], next: null } },
      },
      initial: { instruction: 'noop', registers: {}, ram: { big: Array.from({ length: 20 }, (_, i) => i) } },
      limit: 2,
    }),
  );
  await button(page, 'Load machine').click();
  await expect(page.getByRole('alert')).toBeHidden();
  await expect(margin(page)).toHaveText('Loaded. Before the first tick.');
  // 16 cells and the button that shows the rest.
  await expect(cells(page, 'big')).toHaveCount(17);
  await button(page, 'all 20 cells').click();
  await expect(cells(page, 'big')).toHaveCount(21);
  await expect(button(page, 'first 16')).toBeFocused();

  await button(page, 'Forward one tick').click();
  await expect(margin(page)).toHaveText('Tick 1: nothing changed. The machine halted.');
});

test('a hold cannot be moved to a gate that only ran because of the first hold', async ({ page }) => {
  await page.goto('/');
  await walkTo(page, 'Your own machine');
  await page.getByRole('textbox', { name: 'Machine JSON' }).fill(JSON.stringify({
    machine: {
      version: 1, entry: 'start', registers: { value: { min: 0, max: 9 } }, banks: {},
      instructions: {
        start: { gates: [{ id: 'branch', bias: 1, terms: [] }], next: { test: 'branch', yes: 'a', no: 'b' } },
        a: { gates: [{ id: 'out', bias: 4, terms: [] }], set: { value: 'out' }, next: null },
        b: { gates: [{ id: 'out', bias: 7, terms: [] }], set: { value: 'out' }, next: null },
      },
    },
    initial: { instruction: 'start', registers: { value: 9 }, ram: {} }, limit: 3,
  }));
  await button(page, 'Load machine').click();
  await button(page, 'Tick 1').click();
  await button(page, 'branch, output 1').click();
  await button(page, 'Tick 2').click();
  await button(page, 'out, output 7').click();
  await expect(margin(page)).toContainText('b.out did not run on tick 2 in the original run.');
  await expect(button(page, 'out, output 7')).toBeVisible();

  // The first hold is still in effect. Release it and the same-named gate in a can be held.
  await button(page, 'Tick 1').click();
  await button(page, 'branch, output 0, held at 0').click();
  await button(page, 'Tick 2').click();
  await button(page, 'out, output 4').click();
  await expect(margin(page)).toContainText('Register value: 4 → 0.');
});

test('clicking marks on a dense tick band selects those ticks', async ({ page }) => {
  await page.goto('/');
  await walkTo(page, 'Your own machine');
  await page.getByRole('textbox', { name: 'Machine JSON' }).fill(JSON.stringify({
    machine: { version: 1, entry: 'loop', registers: {}, banks: {}, instructions: { loop: { gates: [], next: 'loop' } } },
    initial: { instruction: 'loop', registers: {}, ram: {} },
  }));
  await button(page, 'Load machine').click();

  for (const [tick, message] of [[30, 'Tick 30: nothing changed.'], [0, 'Before the first tick.'], [64, 'Out of ticks: the budget is 64.']]) {
    const mark = button(page, `Tick ${tick}`);
    // The page may still be scrolling to the place just walked to, so a click that was aimed while it moved is aimed again.
    await expect(async () => {
      await mark.scrollIntoViewIfNeeded();
      // Click the actual center rather than having Playwright search for an unobstructed point.
      const box = await mark.locator('circle.hit').boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(margin(page)).toContainText(message, { timeout: 1000 });
    }).toPass();
  }
});

test('a tick is played from where the machine stood and ends on the cell it hopped to', async ({ page }) => {
  /** How far the machine's ring is from a cell of the drawing, in pixels, moving or not. With `step`, in the very instant step is pressed. */
  const ringFrom = (cell, step = false) =>
    page.evaluate(
      ([cell, step]) => {
        if (step) document.querySelector('[data-key="Forward one tick"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        const [ring, mark] = ['#stage .machine', `#stage [data-key="cell-${cell}"]`].map(selector => {
          const box = document.querySelector(selector).getBoundingClientRect();
          return [box.x + box.width / 2, box.y + box.height / 2];
        });
        return Math.round(Math.hypot(ring[0] - mark[0], ring[1] - mark[1]));
      },
      [cell, step],
    );
  // The ring is a pencil loop about its cell, so it is on a cell when it is within a few pixels of it. Cells 1 and 4 are far apart.
  const ON = 10;
  await page.goto('/');
  await walkTo(page, 'Pointer chase');
  await button(page, 'tutorial').click();
  await expect(margin(page)).toContainText('Tutorial closed.');
  await expect.poll(() => ringFrom(1)).toBeLessThanOrEqual(ON);
  expect(await ringFrom(4)).toBeGreaterThan(60);

  // In the instant of the press the drawing is already the new one, and the ring has not left the cell it stood on.
  expect(await ringFrom(1, true)).toBeLessThanOrEqual(ON);
  await expect(margin(page)).toHaveText('Tick 1: position 1 → 4, cursor 0 → 1, visits[0] ← 1.');
  await expect(cells(page, 'visits')).toHaveText(['1', '0', '0', '0', '0', '0', '0', '0']);
  // It travels, and comes to rest on the cell it hopped to.
  await expect.poll(() => ringFrom(4)).toBeLessThanOrEqual(ON);

  // A second and third press before the motion is over cut it short. Nothing is skipped or left half-way.
  await page.evaluate(() => {
    for (let press = 0; press < 2; press++) document.querySelector('[data-key="Forward one tick"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await expect(margin(page)).toHaveText('Tick 3: position 2 → 0, cursor 2 → 3, visits[2] ← 2. The machine halted.');
  await expect(cells(page, 'visits')).toHaveText(['1', '4', '2', '0', '0', '0', '0', '0']);
  await button(page, 'Tick 1').click();
  await expect.poll(() => ringFrom(4)).toBeLessThanOrEqual(ON);
});

test('the arrow lands on the whole notebook page, on a phone as on a desktop', async ({ page }) => {
  for (const [width, height] of [
    [390, 664],
    [1280, 720],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    await page.getByRole('link', { name: 'Go to the playground' }).click();
    await expect(page.locator('#table'), `at ${width}×${height}`).toBeInViewport({ ratio: 1 });
    // Nothing of the introduction is left above the page: once the scroll has come to rest, the map, or the page itself, starts the screen under a small margin.
    const top = () =>
      page.evaluate(() => {
        const map = document.getElementById('map').getBoundingClientRect();
        const table = document.getElementById('table').getBoundingClientRect();
        return Math.min(Math.abs(map.top), Math.abs(table.top));
      });
    await expect.poll(top, `at ${width}×${height}`).toBeLessThanOrEqual(8);
  }
});

/**
 * Half a second after a walk arrives, the page lets go of the height it held and scrolls onto the screen. A press made as
 * that scroll starts lands beside its mark, so wait until the page has let go and two looks in a row find it where it was.
 */
async function atRest(page) {
  await expect.poll(() => page.evaluate(() => document.getElementById('table').style.minHeight)).toBe('');
  let last;
  const still = async () => {
    const now = await page.evaluate(() => scrollY);
    const same = now === last;
    last = now;
    return same;
  };
  await expect.poll(still).toBe(true);
}

/**
 * Walks the places of one page at one size, through each tutorial and into its task, and says where the notebook page outgrew
 * the screen. Where the screen has the room, it also says where the drawing moved: what is written above it always takes the
 * same room, so it starts at one height on every sentence of every place. A short phone cannot spare that room. The reader's
 * turn has more on the page, and keeps the drawing where it was only on a screen that is 740px tall or more.
 */
async function fitsOneScreen(page, path, places, [width, height]) {
  await page.setViewportSize({ width, height });
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  const short = width <= 720 && height <= 620;
  let drawnAt;
  const fits = async (where, turn = false) => {
    expect((await page.locator('#table').boundingBox()).height, `${where}, at ${width}×${height}`).toBeLessThanOrEqual(height);
    expect(await sideways(page), `${where}, at ${width}×${height}`).toBeLessThanOrEqual(0);
    if (short || (turn && height < 740)) return;
    const top = await page.evaluate(() => document.querySelector('#stage .circle-figure, #stage .dial-figure').getBoundingClientRect().top - document.getElementById('table').getBoundingClientRect().top);
    drawnAt ??= top;
    // Compared as measured, not rounded: Firefox puts the drawing 169.50006px down on one place and 169.49998px on the next,
    // which is the same place and rounds to two different numbers.
    expect(Math.abs(top - drawnAt), `how far the drawing moved: ${where}, at ${width}×${height}, from ${drawnAt} to ${top}`).toBeLessThan(0.5);
  };
  for (const [index, place] of places.entries()) {
    if (index || path === '/') {
      await walkTo(page, place);
      await atRest(page);
    }
    const count = page.getByText(/^\d+ of \d+$/);
    const frames = Number((await count.textContent()).split(' of ')[1]);
    for (let frame = 1; frame <= frames; frame++) {
      await expect(count).toHaveText(`${frame} of ${frames}`);
      await fits(`${place}, sentence ${frame}`);
      if (frame === frames) break;
      // Do what the sentence asks when it asks for one mark; otherwise move on with next or skip.
      if ((await drawn(page).count()) === 1) await drawn(page).click();
      else await onward(page).click();
    }
    if ((await onward(page).textContent()) !== 'your turn') continue;
    // The reader's turn: stepped, with a gate picked, and with it held.
    await onward(page).click();
    await fits(`${place}, your turn`, true);
    await button(page, 'Forward one tick').click();
    await fits(`${place}, your turn, stepped`, true);
    const gate = page.locator('#stage').getByRole('button', { name: /, output \d+/ }).first();
    await gate.click();
    await fits(`${place}, your turn, a gate picked`, true);
    await page.locator('#stage').getByRole('button', { name: /, output \d+/ }).first().click();
    await fits(`${place}, your turn, a gate held`, true);
  }
}
test('on a laptop the map stays on the screen, above the page, after a walk', async ({ page }) => {
  // Two rows of places would push the map off a window this tall, so the networks set apart stand beside the trail.
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const [path, place] of [
    ['/', 'Three colors'],
    ['/sokoban.html', 'Two crates'],
  ]) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    await walkTo(page, place);
    await atRest(page);
    await expect(page.locator('#map'), path).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#table'), path).toBeInViewport({ ratio: 1 });
  }
  // The way to the Sokoban notebook is still written beside its place, and ends inside the page.
  await page.goto('/');
  const link = await page.getByRole('link', { name: 'Open the Sokoban notebook' }).boundingBox();
  const table = await page.locator('#table').boundingBox();
  expect(link.x + link.width).toBeLessThanOrEqual(table.x + table.width);
});

// The smallest phone, a phone with the browser's bars showing, a narrow tall phone, a current phone, a short laptop, and a desktop.
const sizes = [
  [320, 568],
  [375, 548],
  [360, 740],
  [390, 664],
  [1024, 600],
  [1280, 720],
];

test('the page fits one screen at every step, and never scrolls sideways', async ({ page }) => {
  // Every walk and every tick is played, at five sizes.
  test.setTimeout(180_000);
  // One ReLU is where the page opens; walking to it is walking nowhere.
  for (const size of sizes) await fitsOneScreen(page, '/index.html', ['One ReLU', 'Pointer chase', 'Shortest-path relaxation', 'Pointer cycle', 'Invalid pointer'], size);
});

test('on a tall desktop the drawing stays where it is when the tutorial hands over to the reader', async ({ page }) => {
  await fitsOneScreen(page, '/index.html', ['One ReLU', 'Pointer chase', 'Shortest-path relaxation'], [1280, 800]);
  await fitsOneScreen(page, '/sokoban.html', ['A turn', 'The field by gates'], [1280, 800]);
});

test('the networks from Neurons by Hand fit one screen too', async ({ page }) => {
  test.setTimeout(180_000);
  for (const size of sizes) await fitsOneScreen(page, '/', ['Three colors', 'The road home', 'Sokoban: one crate'], size);
});

test('the rooms of the Sokoban notebook fit one screen, up to eight crates', async ({ page }) => {
  test.setTimeout(360_000);
  const rooms = ['A turn', 'Two crates', 'Three crates', 'Order matters', 'The field by gates', 'Eight crates', 'Eight, scattered', 'A fault'];
  for (const size of sizes) await fitsOneScreen(page, '/sokoban.html', rooms, size);
});

test('three colors: a hold removes the answer on one ball and changes it on another', async ({ page }) => {
  await page.goto('/');
  // The networks are set apart on the map, under a name that says where they come from.
  await expect(page.locator('#map').getByText('Neurons by Hand')).toBeVisible();
  await walkTo(page, 'Three colors');
  await atRest(page);
  await button(page, 'Forward one tick').click();
  await expect(page.locator('#stage').getByText('says red')).toBeVisible();
  await button(page, 'reddish, output 300').click();
  await expect(page.getByText('reddish ReLU(0 + 440 − 80 − 60) = 300')).toBeVisible();
  await button(page, 'next').click();
  await expect(page.getByText('greenish ReLU(0 − 220 + 160 − 60) = 0')).toBeVisible();
  await button(page, 'next').click();

  await button(page, 'reddish, output 300').click();
  await expect(margin(page)).toHaveText('reddish is held at 0. Register reddish: 300 → Unchanged. The run is now 1 tick, halted; it was 1.');
  await expect(page.locator('#stage').getByText('silence')).toBeVisible();
  // Released, the same gates are shown on a mix, where two of them are lit.
  await button(page, 'reddish, output 0, held at 0').click();
  await expect(page.locator('#stage').getByText('says green')).toBeVisible();
  await expect(page.locator('#stage [aria-label="reddish, output 150"]')).toBeVisible();
  await expect(page.locator('#stage [aria-label="greenish, output 180"]')).toBeVisible();

  // The task is set on the mix: there, holding the winner hands the answer to the gate behind it.
  await button(page, 'your turn').click();
  await expect(page.getByText('Your turn. On this ball, make it say red.')).toBeVisible();
  await button(page, 'Forward one tick').click();
  await button(page, 'greenish, output 180').click();
  await button(page, 'greenish, output 180').click();
  await expect(page.locator('#stage').getByText('says red')).toBeVisible();
  await expect(margin(page)).toHaveText('It says red. Holding greenish changed the answer; on the first ball, holding reddish removed it.');
  await expect(page.getByRole('button', { name: 'Three colors: colors, finished. You are here.' })).toBeVisible();
});

test('the road home: a refused offer is made again, and the run ends where it would have', async ({ page }) => {
  await page.goto('/');
  await walkTo(page, 'The road home');
  await atRest(page);
  await button(page, 'Forward one tick').click();
  await expect(margin(page)).toHaveText('Tick 1: road 18 → 17, changed 0 → 1, distance[1] ← 4, parent[1] ← 0.');
  await button(page, 'Tick 6').click();
  await button(page, 'saved, output 1').click();
  await expect(page.getByText('saved ReLU(0 + 4 − 3) = 1')).toBeVisible();
  await button(page, 'next').click();
  await expect(cells(page, 'distance')).toHaveText(['0', '3', '1', '64', '64', '64']);
  await expect(cells(page, 'parent')).toHaveText(['0', '2', '0', '0', '0', '0']);
  await button(page, 'next').click();
  await button(page, 'improves, output 1').click();
  await expect(margin(page)).toHaveText('improves is held at 0. RAM write 1: distance[1] ← 3 → No write. The run is now 57 ticks, halted; it was 38.');
  await button(page, 'improves, output 0, held at 0').click();
  await expect(margin(page)).toHaveText('Released. Tick 38: road 0 → 18. The machine halted.');

  // Outside the tutorial, the end of the run has the path lab's distances.
  await button(page, 'tutorial').click();
  await expect(cells(page, 'distance')).toHaveText(['0', '3', '1', '4', '5', '8']);
  await expect(cells(page, 'parent')).toHaveText(['0', '2', '0', '1', '3', '4']);
  // And so has the end of the held run, 19 ticks later.
  await button(page, 'Tick 6').click();
  await button(page, 'improves, output 1').click();
  await button(page, 'improves, output 1').click();
  await button(page, 'Tick 57').click();
  await expect(margin(page)).toHaveText(/The machine halted\.$/);
  await expect(cells(page, 'distance')).toHaveText(['0', '3', '1', '4', '5', '8']);
});

test('Sokoban: one crate is the introduction, and its task leads to a notebook of its own', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Open the Sokoban notebook' })).toHaveAttribute('href', './sokoban.html');
  await walkTo(page, 'Sokoban: one crate');
  await atRest(page);
  await button(page, 'next').click();
  await button(page, 'next').click();
  // A guess between the squares beside the player. West is closer too, but it is asked after south.
  await button(page, 'Square 4, 5 from the spot').click();
  await expect(margin(page)).toHaveText('West is one closer too, but south is asked before west.');
  await button(page, 'Square 12, 5 from the spot').click();
  await expect(margin(page)).toHaveText('Tick 1: player 5 → 12.');
  await button(page, 'goWest, output 0').click();
  await expect(page.getByText('goWest ReLU(0 + 1 + 0 + 0 − 1) = 0')).toBeVisible();
  await button(page, 'next').click();
  await button(page, 'south, output 1').click();
  await expect(margin(page)).toHaveText('south is held at 0. Register player: 12 → 4. The run is now 9 ticks, halted; it was 9.');
  await button(page, 'next').click();
  // The held run is played to its end: another way round, and the crate is still pushed home.
  await expect(margin(page)).toHaveText('Tick 9: crate 17 → 10, player 24 → 17, pushes 1 → 0. The machine halted.', { timeout: 12_000 });
  await expect(page.locator('#stage').getByText('on target')).toBeVisible();

  await button(page, 'your turn').click();
  await button(page, 'Forward one tick').click();
  await button(page, 'moved, output 1').click();
  await expect(margin(page)).toHaveText('The crate is home, and nobody pushed it. push never checks where the player stands: only walk made that true.');
  await button(page, 'walk on to the Sokoban notebook').click();
  await expect(page).toHaveURL(/\/sokoban\.html$/);
  await expect(heading(page, 'A turn')).toBeVisible();
});

test('the Sokoban notebook: a push turns to the next stored board, and a hold cuts the plan short', async ({ page }) => {
  await page.goto('/sokoban.html');
  // The film is fetched only when it is played.
  await expect(page.locator('video')).toHaveAttribute('preload', 'none');
  // Its poster ships with the page: loading the notebook asks nothing of another site.
  await expect(page.locator('video')).toHaveAttribute('poster', './one-crate-to-eight.webp');
  await expect(heading(page, 'A turn')).toBeVisible();
  await expect(page.locator('#stage').getByText('board 1 of 4')).toBeVisible();
  await button(page, 'next').click();
  await button(page, 'Forward one tick').click();
  await button(page, 'next').click();
  await expect(page.getByText('Tick 7: moved is 0.')).toBeVisible();
  await button(page, 'Forward one tick').click();
  // The player's register is an address on a board: square 24 of board 2 is 42 + 24.
  await expect(margin(page)).toHaveText('Tick 8: at 31 → 66, board 0 → 1, crates[0] ← 17.');
  await expect(page.locator('#stage').getByText('board 2 of 4')).toBeVisible();
  await expect(cells(page, 'crates')).toHaveText(['17']);
  await button(page, 'more, output 1').click();
  await button(page, 'more, output 1').click();
  await expect(margin(page)).toHaveText('more is held at 0. Next instruction: walk → Halt. The run is now 8 ticks, halted; it was 16.');
  await button(page, 'more, output 0, held at 0').click();
  await expect(margin(page)).toHaveText('Released. Tick 16: at 136 → 135, crates[0] ← 8. The machine halted.');
  await expect(page.locator('#stage').getByText('1 / 1 on target')).toBeVisible();

  await button(page, 'your turn').click();
  await expect(page.getByText('Your turn. Stop the run one push short of home.')).toBeVisible();
  await button(page, 'Tick 14').click();
  await button(page, 'more, output 1').click();
  await expect(margin(page)).toHaveText('One push short. The crate stands beside its ring, and nothing in the machine knows the plan was longer.');
  await expect(cells(page, 'crates')).toHaveText(['9']);
  await button(page, 'walk on to Two crates').click();
  await expect(heading(page, 'Two crates')).toBeVisible();
  await expect(page.locator('#stage').getByText('0 / 2 on target')).toBeVisible();
});

test('order matters: the plan passes the near ring by, and a hold that stops there strands the other crate', async ({ page }) => {
  await page.goto('/sokoban.html');
  await walkTo(page, 'Order matters');
  await atRest(page);
  // One push puts the upper crate on the near ring, square 7. The next takes it on to the corner.
  await button(page, 'Tick 6').click();
  await expect(margin(page)).toHaveText('Tick 6: at 21 → 56, board 0 → 1, crates[0] ← 7.');
  await button(page, 'Tick 8').click();
  await expect(cells(page, 'crates')).toHaveText(['0', '28']);
  await button(page, 'next').click();
  await button(page, 'next').click();
  await expect(page.locator('#stage').getByText('2 / 2 on target')).toBeVisible();

  await button(page, 'your turn').click();
  await button(page, 'Tick 6').click();
  await button(page, 'more, output 1').click();
  await expect(margin(page)).toHaveText('It is on a ring, and it walls the lower crate off from the other. No gate can tell: the order lived in the plan.');
  await expect(cells(page, 'crates')).toHaveText(['7', '28']);
});

test('the field by gates: the distances are relaxed pass by pass, and a walk sent out too soon fails', async ({ page }) => {
  await page.goto('/sokoban.html');
  await walkTo(page, 'The field by gates');
  await atRest(page);
  // Nothing is stored but the spot behind the crate: of the eight squares round the crate, seven are not reached yet.
  await expect(page.locator('#stage').getByText('7 still ?')).toBeVisible();
  await button(page, 'Tick 3').click();
  await expect(margin(page)).toHaveText('Tick 3: road 14 → 13, changed 0 → 1, distance[6] ← 1.');
  await button(page, 'improves, output 1').click();
  await expect(page.getByText('improves ReLU(0 + 62 − 61) = 1')).toBeVisible();
  await button(page, 'next').click();
  // The end of the first pass. Two squares are still unknown, and the player stands on one of them.
  await expect(page.locator('#stage').getByText('2 still ?')).toBeVisible();
  await button(page, 'go, output 1').click();
  await expect(margin(page)).toHaveText('go is held at 0. Next instruction: relax → walk. The run is now 18 ticks, failed; it was 56.');
  await button(page, 'go, output 0, held at 0').click();
  await expect(margin(page)).toHaveText('Released. Tick 56: crate 4 → 1, player 7 → 4, pushes 1 → 0. The machine halted.');
  await expect(page.locator('#stage').getByText('on target')).toBeVisible();

  // The reader's turn: the third pass improves nothing, so the run can do without it.
  await button(page, 'your turn').click();
  await button(page, 'Tick 34').click();
  // After two passes every square knows its distance; the crate's own square keeps the 63 that a ? is stored as.
  await expect(cells(page, 'distance')).toHaveText(['3', '4', '3', '2', '63', '2', '1', '0', '1']);
  await button(page, 'go, output 1').click();
  await expect(margin(page)).toHaveText('Pass 3 improved nothing: it was only there to find that out. Without it the run is 17 ticks shorter.');
});

test('eight crates: the room keeps only the numbers a walk can choose from, and the plan is still cut by one hold', async ({ page }) => {
  await page.goto('/sokoban.html');
  const numbers = page.locator('#stage .square text');
  // With three crates every free square says how far it is. With eight, only the squares closer than the player do.
  await walkTo(page, 'Three crates');
  await atRest(page);
  await expect(numbers).toHaveCount(36);
  await walkTo(page, 'Eight crates');
  await atRest(page);
  await expect(numbers).toHaveText(['0', '1', '1', '2']);
  await button(page, 'Forward one tick').click();
  await expect(numbers).toHaveText(['0', '1']);
  await button(page, 'Tick 4').click();
  await expect(page.locator('#stage').getByText('board 2 of 8')).toBeVisible();
  await expect(page.locator('#stage').getByText('1 / 8 on target')).toBeVisible();

  await button(page, 'next').click();
  await button(page, 'your turn').click();
  await button(page, 'Tick 19').click();
  await button(page, 'more, output 1').click();
  await expect(margin(page)).toHaveText('Four are home. The other four boards were stored all the same, and nothing read them.');
  await expect(page.locator('#stage').getByText('4 / 8 on target')).toBeVisible();
});

test('a fault: the run fails on its last push, and holding the gate that is wired wrong brings both crates home', async ({ page }) => {
  await page.goto('/sokoban.html');
  await walkTo(page, 'A fault');
  await atRest(page);
  await button(page, 'Tick 22').click();
  // The push is thrown away whole, so the second crate stays where the fifth push left it.
  await expect(margin(page)).toHaveText('Tick 22 failed: Register at 274 is outside [0, 251]. Nothing was written.');
  await expect(page.locator('#stage').getByText('1 / 2 on target')).toBeVisible();
  await button(page, 'next').click();

  // The tutorial does not name the gate. A hold that is not the cure leaves the run failed.
  await button(page, 'your turn').click();
  await expect(page.getByText('Your turn. Hold the gate at fault, so both crates come home.')).toBeVisible();
  await button(page, 'Tick 22').click();
  await expect(cells(page, 'crates')).toHaveText(['3', '22']);
  await button(page, 'follow, output 274').click();
  await button(page, 'follow, output 274').click();
  await expect(margin(page)).toContainText('follow is held at 0.');
  await expect(margin(page)).toContainText('failed');
  await button(page, 'follow, output 0, held at 0').click();
  // remain says a board is left after the last one. Held at 0, the push is the plan's last, and the run halts.
  await button(page, 'remain, output 1').click();
  await button(page, 'remain, output 1').click();
  await expect(margin(page)).toHaveText('Both are home. remain was wired for 7 boards, and 6 were stored.');
  await expect(page.locator('#stage').getByText('2 / 2 on target')).toBeVisible();
  await expect(cells(page, 'crates')).toHaveText(['3', '21']);
});
