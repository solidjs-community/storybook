/**
 * Renders the Solid 1 example's built Storybook in headless Chromium and clicks its counter.
 * The lab owns Playwright, so the Solid 1 example is checked from here.
 *
 * Run after `bun run build-storybook` in examples/solid1:
 *   bun scripts/check-solid1-render.ts
 */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

import { serveStatic } from './static-server';

const staticDir = resolve(process.cwd(), '../solid1/storybook-static');
const storyId = 'solid-1-counter--default';

function fail(message: string): never {
    console.error(`FAIL: ${ message }`);
    process.exit(1);
}

if (!existsSync(join(staticDir, 'iframe.html'))) {
    fail(`No Storybook build at ${ staticDir }. Run \`bun run build-storybook\` in examples/solid1 first.`);
}

const server = await serveStatic(staticDir);
const browser = await chromium.launch();
const errors: string[] = [];

try {
    const page = await browser.newPage();

    page.on('pageerror', error => errors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'error') {
            errors.push(message.text());
        }
    });

    await page.goto(`${ server.url }/iframe.html?id=${ storyId }&viewMode=story`);

    const value = page.getByTestId('counter-value');

    await value.waitFor({ timeout: 15_000 });

    if ((await value.textContent()) !== '0') {
        fail(`Counter starts at ${ await value.textContent() }, expected 0.`);
    }

    await page.getByRole('button', { name: 'Increment' }).click();

    if ((await value.textContent()) !== '1') {
        fail(`Counter shows ${ await value.textContent() } after one click, expected 1.`);
    }

    if (errors.length > 0) {
        fail(`The page logged errors:\n${ errors.join('\n') }`);
    }

    console.log(`OK  Solid 1 Counter renders and increments (${ storyId })`);
}
finally {
    await browser.close();
    server.close();
}
