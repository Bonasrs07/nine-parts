import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';
import { validateBytes } from 'gltf-validator';
import { PNG } from 'pngjs';
import { encodeDesign } from '../../engine/design';
import { buildGlb } from '../../engine/glb';
import { DEFAULT_COLORS } from '../../engine/parts';

/** Fails any test during which the page logged an error. */
const test = base.extend<{ expectedErrors: RegExp; quiet: void }>({
  expectedErrors: [/(?!)/, { option: true }],
  quiet: [
    async ({ page, expectedErrors }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await use();
      expect(errors.filter((error) => !expectedErrors.test(error))).toEqual([]);
    },
    { auto: true },
  ],
});

async function open(page: Page, path = '/'): Promise<void> {
  await page.goto(path);
  await expect(page.locator('.stage')).toHaveAttribute('data-state', 'ready');
}

async function picture(page: Page): Promise<PNG> {
  // Two frames: one for React to pass the change on, one for the stage to draw it.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const url = await page.locator('canvas').evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL());
  return PNG.sync.read(Buffer.from(url.split(',')[1] ?? '', 'base64'));
}

/** Middle of everything on stage that is clearly magenta, as a fraction of the canvas. */
function findMagenta(image: PNG): { count: number; x: number; y: number } {
  let [count, x, y] = [0, 0, 0];
  for (let i = 0; i < image.data.length; i += 4) {
    const [r, g, b] = [image.data[i], image.data[i + 1], image.data[i + 2]] as [number, number, number];
    if (r < 120 || b < 120 || g > r * 0.55 || g > b * 0.55) continue;
    count++;
    x += (i / 4) % image.width;
    y += Math.floor(i / 4 / image.width);
  }
  return { count, x: x / count / image.width, y: y / count / image.height };
}

const part = (page: Page, name: string) => page.locator('.part', { hasText: name });

test('a chosen colour reaches the shoe, the address and the next visit', async ({ page }) => {
  await open(page);
  await expect(page.getByText('Demo', { exact: true })).toBeVisible();
  expect(findMagenta(await picture(page)).count).toBe(0);

  await page.getByLabel('Hex').fill('#ff00ff');
  expect(findMagenta(await picture(page)).count).toBeGreaterThan(500);

  await expect(page).toHaveURL(`/?design=${encodeDesign({ ...DEFAULT_COLORS, saddle: '#ff00ff' })}`);
  await page.reload();
  await expect(page.locator('.stage')).toHaveAttribute('data-state', 'ready');
  await expect(part(page, 'Saddle')).toContainText('#ff00ff');
  expect(findMagenta(await picture(page)).count).toBeGreaterThan(500);
});

test('swatches paint the part that is open, and only that one', async ({ page }) => {
  await open(page);
  await part(page, 'Laces').click();
  await page.getByRole('button', { name: 'Cobalt' }).click();
  await expect(part(page, 'Laces')).toContainText('#2747b0');
  await expect(part(page, 'Saddle')).toContainText(DEFAULT_COLORS.saddle);
});

test('pressing a part of the shoe opens it in the list', async ({ page }) => {
  await open(page, `/?design=${encodeDesign({ ...DEFAULT_COLORS, toe: '#ff00ff' })}`);
  await expect(part(page, 'Toe guard')).toHaveAttribute('aria-expanded', 'false');
  const { x, y } = findMagenta(await picture(page));
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('no canvas');
  await page.mouse.click(box.x + x * box.width, box.y + y * box.height);
  await expect(part(page, 'Toe guard')).toHaveAttribute('aria-expanded', 'true');
  await expect(part(page, 'Toe guard')).toBeInViewport();
});

test('the API sends the same file, and it looks the same on stage', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Harbour' }).click();
  const before = await picture(page);
  await page.getByRole('button', { name: 'Compare with the API' }).click();
  await expect(page.locator('.result')).toHaveAttribute('data-match', 'true');
  await expect(page.locator('.stage')).toHaveAttribute('data-source', 'api');
  await page.waitForTimeout(300);
  const after = await picture(page);
  expect(after.width).toBe(before.width);
  expect(Buffer.compare(after.data, before.data)).toBe(0);
});

test('a colour changed right after the comparison wins over the file that arrived', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Compare with the API' }).click();
  await expect(page.locator('.stage')).toHaveAttribute('data-source', 'api');
  await page.getByLabel('Hex').fill('#ff00ff');
  await expect(page.locator('.stage')).toHaveAttribute('data-source', 'browser');
  await expect(page.locator('.result')).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(findMagenta(await picture(page)).count).toBeGreaterThan(500);
});

test('the downloaded file is a valid model, byte for byte the one the engine makes', async ({ page }) => {
  await open(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download .glb' }).click(),
  ]);
  const file = new Uint8Array(await readFile(await download.path()));
  expect(download.suggestedFilename()).toBe('sneaker.glb');
  // Built by Node here and by Chromium there.
  expect(Buffer.compare(file, buildGlb(DEFAULT_COLORS))).toBe(0);
  expect((await validateBytes(file)).issues.numErrors).toBe(0);
});

test('taking the shoe apart shows nine numbers inside the stage', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Take apart' }).click();
  await expect(page.locator('.markers')).toHaveCSS('opacity', '1');
  const stage = await page.locator('.stage').boundingBox();
  if (!stage) throw new Error('no stage');
  for (const marker of await page.locator('.markers button').all()) {
    const box = await marker.boundingBox();
    if (!box) throw new Error('marker is not shown');
    expect(box.x).toBeGreaterThan(stage.x);
    expect(box.x + box.width).toBeLessThan(stage.x + stage.width);
    expect(box.y).toBeGreaterThan(stage.y);
    expect(box.y + box.height).toBeLessThan(stage.y + stage.height);
  }
  await page.locator('[data-marker="outsole"]').click();
  await expect(part(page, 'Outsole')).toHaveAttribute('aria-expanded', 'true');
});

/** Swipes across the shoe with a finger on the phone, and with the mouse on the desktop. */
async function swipe(page: Page, isMobile: boolean): Promise<void> {
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('no canvas');
  const at = (step: number) => ({ x: box.x + box.width * (0.35 + 0.06 * step), y: box.y + box.height * 0.5 });
  if (!isMobile) {
    await page.mouse.move(at(0).x, at(0).y);
    await page.mouse.down();
    for (let step = 1; step <= 5; step++) await page.mouse.move(at(step).x, at(step).y);
    await page.mouse.up();
    return;
  }
  // Sent without waiting in between: only a quick flick makes the browser hold back the next tap.
  const finger = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', step?: number) =>
    finger.send('Input.dispatchTouchEvent', { type, touchPoints: step === undefined ? [] : [at(step)] });
  await Promise.all([
    touch('touchStart', 0),
    ...[1, 2, 3, 4, 5].map((step) => touch('touchMove', step)),
    touch('touchEnd'),
  ]);
}

test.describe('with movement on, as most visitors have it', () => {
  // Fewer pixels, because here the processor draws every frame of the movement.
  test.use({ contextOptions: { reducedMotion: 'no-preference' }, deviceScaleFactor: 1 });
  test.beforeEach(async ({ page, isMobile }) => {
    test.slow();
    if (!isMobile) await page.setViewportSize({ width: 960, height: 480 });
  });

  test('Reset view wins over a shoe that is still turning from a swipe', async ({ page, isMobile }) => {
    await open(page, `/?design=${encodeDesign({ ...DEFAULT_COLORS, toe: '#ff00ff' })}`);
    const start = findMagenta(await picture(page));
    await swipe(page, isMobile);
    await expect
      .poll(async () => Math.abs(findMagenta(await picture(page)).x - start.x), { timeout: 30_000 })
      .toBeGreaterThan(0.01);

    const reset = page.getByRole('button', { name: 'Reset view' });
    await (isMobile ? reset.tap() : reset.click());
    await page.waitForTimeout(1500);
    const end = findMagenta(await picture(page));
    expect(Math.abs(end.x - start.x)).toBeLessThan(0.005);
    expect(Math.abs(end.y - start.y)).toBeLessThan(0.005);
  });

  test('a button pressed right after a quick swipe still answers', async ({ page, isMobile }) => {
    await open(page);
    await swipe(page, isMobile);
    const button = page.getByRole('button', { name: 'Take apart' });
    await (isMobile ? button.tap() : button.click());
    await expect(page.getByRole('button', { name: 'Put together' })).toBeVisible();
  });
});

test('an unfinished hex code leaves the shoe alone and says what is missing', async ({ page }) => {
  await open(page);
  await page.getByLabel('Hex').fill('#ff0');
  await expect(page.getByText('Six digits, like')).toBeVisible();
  await expect(part(page, 'Saddle')).toContainText(DEFAULT_COLORS.saddle);
  await page.getByLabel('Hex').blur();
  await expect(page.getByLabel('Hex')).toHaveValue(DEFAULT_COLORS.saddle);
});

test('a broken link says so and shows the standard shoe', async ({ page }) => {
  await open(page, '/?design=1abc');
  await expect(page.getByText('That link does not hold a complete design')).toBeVisible();
  await expect(part(page, 'Saddle')).toContainText(DEFAULT_COLORS.saddle);
});

test('has no accessibility violations that axe can find', async ({ page }) => {
  await open(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('fits the width of the screen, and Tab never lands behind the stage', async ({ page, isMobile }) => {
  await open(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  if (!isMobile) return;
  await part(page, 'Upper').focus();
  for (let press = 0; press < 40; press++) {
    await page.keyboard.press(press < 30 ? 'Tab' : 'Shift+Tab');
    const hidden = await page.evaluate(() => {
      const focused = document.activeElement;
      const stage = document.querySelector('.stage');
      if (!focused || !stage || focused === document.body || stage.contains(focused)) return false;
      return focused.getBoundingClientRect().top < stage.getBoundingClientRect().bottom;
    });
    expect(hidden).toBe(false);
  }
});

test.describe('when something is missing', () => {
  test.use({ expectedErrors: /Failed to load resource|WebGL/i });

  test('the API being down does not cost anyone their design', async ({ page }) => {
    await open(page);
    await page.getByLabel('Hex').fill('#ff00ff');
    await page.route('**/api/**', (route) => route.fulfill({ status: 503, body: '' }));
    await page.getByRole('button', { name: 'Compare with the API' }).click();
    await expect(page.getByText('The API answered 503.')).toBeVisible();
    await expect(part(page, 'Saddle')).toContainText('#ff00ff');
  });

  test('a page sent in place of the API answer is reported in plain words', async ({ page }) => {
    await open(page);
    await page.route('**/api/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    await page.getByRole('button', { name: 'Compare with the API' }).click();
    await expect(page.getByText('The API is not answering right now.')).toBeVisible();
  });

  test('a browser without 3D can still choose colours and download', async ({ page }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
    await page.goto('/');
    await expect(page.getByText('This browser cannot draw in 3D.')).toBeVisible();
    await part(page, 'Laces').click();
    await page.getByRole('button', { name: 'Plum' }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download .glb' }).click(),
    ]);
    const file = await readFile(await download.path());
    expect(Buffer.compare(file, buildGlb({ ...DEFAULT_COLORS, laces: '#6b2e4f' }))).toBe(0);
  });

  test('a browser without 3D is not told that it is looking at a model', async ({ page }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Compare with the API' }).click();
    await expect(page.getByText(/^Identical/)).toBeVisible();
    await expect(page.getByText('You are looking at the file the API sent')).toBeHidden();
  });
});
