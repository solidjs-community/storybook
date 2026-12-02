/**
 * Drives a built Storybook the way a user does, in headless Chromium: edit args in Controls,
 * toggle the Outline tool, change the Background, reload the story. After each change the
 * story must still be on screen and show the new value. A story that vanishes, or stops
 * following Controls, fails here before it ships.
 *
 * The story is the Counter of `examples/lab/src/scenarios/interactions/Counter.tsx` (a `label` arg,
 * `counter-label` and `counter-value` test ids, an Increment button) with no play function, and
 * the docs page is its autodocs page.
 *
 * Run after `storybook build`:
 *   bun scripts/check-ui.ts --static storybook-static --story tests-controls--default \
 *       --docs tests-controls--docs
 */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

import { serveStatic } from './static-server';

import type { FrameLocator, Locator, Page } from 'playwright';

const { values } = parseArgs({
    options: {
        static: { type: 'string' },
        story: { type: 'string' },
        docs: { type: 'string' },
    },
});

const staticDir = values.static && resolve(process.cwd(), values.static);
const storyId = values.story;
const docsId = values.docs;

function fail(message: string): never {
    console.error(`FAIL: ${ message }`);
    process.exit(1);
}

if (!staticDir || !storyId || !docsId) {
    fail('Usage: check-ui.ts --static <dir> --story <id> --docs <id>');
}

if (!existsSync(join(staticDir, 'iframe.html'))) {
    fail(`No Storybook build at ${ staticDir }. Run \`storybook build\` there first.`);
}

// Storybook's own manager UI. These labels are part of Storybook 11's toolbar.
const toolbar = {
    outline: '[aria-label="Outline tool"]',
    background: '[aria-label="Preview background"]',
    reload: '[aria-label="Reload story"]',
};
const labelControlSelector = 'textarea[name="label"]';
const darkBackground = 'rgb(51, 51, 51)';
const timeout = 10_000;

/** Polls `read` until `accept` likes the value, then reports what `what` was when it did not. */
async function until<T>(what: string, read: () => Promise<T>, accept: (value: T) => boolean): Promise<void> {
    const deadline = Date.now() + timeout;
    let last: T | undefined;

    while (Date.now() < deadline) {
        last = await read().catch(() => undefined);

        if (last !== undefined && accept(last)) {
            return;
        }

        await new Promise(done => setTimeout(done, 100));
    }

    fail(`${ what } (last seen: ${ JSON.stringify(last) })`);
}

const text = (locator: Locator) => locator.textContent({ timeout: 1000 });
const outlineOf = (locator: Locator) => locator.evaluate(element => getComputedStyle(element).outlineStyle, undefined, { timeout: 1000 });
const bodyBackground = (frame: FrameLocator) => frame.locator('body').evaluate(body => getComputedStyle(body).backgroundColor, undefined, { timeout: 1000 });

async function pickBackground(page: Page, name: string) {
    await page.locator(toolbar.background).first().click();
    await page.getByRole('option', { name, exact: true }).click();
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

    // A story opened with args in the URL must render them on the first pass.
    await page.goto(`${ server.url }/?path=/story/${ storyId }&args=label:From+URL`);

    const preview = page.frameLocator('#storybook-preview-iframe');
    const label = preview.getByTestId('counter-label');
    const value = preview.getByTestId('counter-value');
    const labelControl = page.locator(labelControlSelector);

    await until('The story did not render the args from the URL', () => text(label), shown => shown === 'From URL');
    console.log('OK  first render uses the args from the URL');

    await page.goto(`${ server.url }/?path=/story/${ storyId }&addonPanel=storybook/controls/panel`);
    await until('The story did not render', () => text(value), shown => shown === '0');
    await preview.getByRole('button', { name: 'Increment' }).click();
    await until('The story did not react to a click', () => text(value), shown => shown === '1');
    console.log('OK  story renders and reacts to a click');

    // The counter state survives every update below: the story is updated in place, not remounted.
    await labelControl.fill('Changed label');
    await until('Editing the label in Controls did not reach the story', () => text(label), shown => shown === 'Changed label');
    await until('Editing a control remounted the story', () => text(value), shown => shown === '1');
    console.log('OK  Controls update the story in place');

    await page.locator(toolbar.outline).first().click();
    await until('The story vanished after the Outline tool turned on', () => text(label), shown => shown === 'Changed label');
    await until('The Outline tool remounted the story', () => text(value), shown => shown === '1');
    await until('The Outline tool did not apply to the story', () => outlineOf(value), style => style === 'solid');
    console.log('OK  Outline tool keeps the story on screen');

    await labelControl.fill('After outline');
    await until('Controls stopped updating the story after a global changed', () => text(label), shown => shown === 'After outline');
    console.log('OK  Controls still update the story after a global changed');

    await pickBackground(page, 'dark');
    await until('The story vanished after the Background changed', () => text(label), shown => shown === 'After outline');
    await until('The Background remounted the story', () => text(value), shown => shown === '1');
    await until('The Background did not apply to the story', () => bodyBackground(preview), color => color === darkBackground);
    console.log('OK  Background change keeps the story on screen');

    await page.locator(toolbar.outline).first().click();
    await until('The story vanished after the Outline tool turned off', () => text(label), shown => shown === 'After outline');
    await until('The Outline tool did not turn off', () => outlineOf(value), style => style === 'none');
    console.log('OK  Outline tool turns off');

    await page.locator(toolbar.reload).first().click();
    await until('Reload story did not remount the story', () => text(value), shown => shown === '0');
    await until('Reload story lost the current args', () => text(label), shown => shown === 'After outline');
    console.log('OK  Reload story remounts with the current args');

    // The docs page lives in the preview iframe, and its canvases render stories inline in it.
    await page.goto(`${ server.url }/?path=/docs/${ docsId }`);

    const canvases = preview.getByTestId('counter-label');

    await until('The docs page has no inline canvas', () => canvases.count(), count => count > 0);

    const canvasCount = await canvases.count();

    await page.locator(toolbar.outline).first().click();
    await pickBackground(page, 'dark');
    await until('A docs canvas vanished after a global changed', () => canvases.count(), count => count === canvasCount);
    await until('The Outline tool did not apply to the docs page', () => outlineOf(canvases.first()), style => style === 'solid');

    // The docs page re-renders after a global changes and can swap the control out from under the edit, so repeat it until it lands.
    const docsLabelControl = preview.locator(labelControlSelector).first();

    await until('Editing the label on the docs page did not reach the inline canvas', async() => {
        await docsLabelControl.fill('Docs label', { timeout: 1000 });

        return text(canvases.first());
    }, shown => shown === 'Docs label');
    console.log('OK  Docs page keeps its inline canvases and follows Controls');

    if (errors.length > 0) {
        fail(`The page logged errors:\n${ errors.join('\n') }`);
    }

    console.log(`OK  no page errors (${ storyId }, ${ docsId })`);
}
finally {
    await browser.close();
    server.close();
}
