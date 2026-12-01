/**
 * Renders the Solid 1 example's built Storybook in headless Chromium and clicks its counter.
 * The lab owns Playwright, so the Solid 1 example is checked from here.
 *
 * Run after `bun run build-storybook` in examples/solid1:
 *   bun scripts/check-solid1-render.ts
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const staticDir = resolve(process.cwd(), '../solid1/storybook-static');
const storyId = 'solid-1-counter--default';

const contentTypes: Record<string, string> = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
};

function fail(message: string): never {
    console.error(`FAIL: ${ message }`);
    process.exit(1);
}

if (!existsSync(join(staticDir, 'iframe.html'))) {
    fail(`No Storybook build at ${ staticDir }. Run \`bun run build-storybook\` in examples/solid1 first.`);
}

const server = createServer((request, response) => {
    const urlPath = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    const filePath = normalize(join(staticDir, urlPath));

    if (!filePath.startsWith(staticDir + sep) || !existsSync(filePath) || !statSync(filePath).isFile()) {
        response.writeHead(404).end();

        return;
    }

    response.writeHead(200, { 'content-type': contentTypes[extname(filePath)] ?? 'application/octet-stream' });
    createReadStream(filePath).pipe(response);
});

await new Promise<void>(done => server.listen(0, '127.0.0.1', done));

const address = server.address();
const port = typeof address === 'object' && address ? address.port : fail('The static server has no port.');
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

    await page.goto(`http://127.0.0.1:${ port }/iframe.html?id=${ storyId }&viewMode=story`);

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
