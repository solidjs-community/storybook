/** Serves a built Storybook (`storybook-static`) on a free loopback port for the browser checks. */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

const contentTypes: Record<string, string> = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
};

export async function serveStatic(staticDir: string): Promise<{ url: string; close: () => void }> {
    const server = createServer((request, response) => {
        const urlPath = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
        const filePath = normalize(join(staticDir, urlPath.endsWith('/') ? `${ urlPath }index.html` : urlPath));

        if (!filePath.startsWith(staticDir + sep) || !existsSync(filePath) || !statSync(filePath).isFile()) {
            response.writeHead(404).end();

            return;
        }

        response.writeHead(200, { 'content-type': contentTypes[extname(filePath)] ?? 'application/octet-stream' });
        createReadStream(filePath).pipe(response);
    });

    await new Promise<void>(done => server.listen(0, '127.0.0.1', done));

    const address = server.address();

    if (typeof address !== 'object' || !address) {
        throw new Error('The static server has no port.');
    }

    return { url: `http://127.0.0.1:${ address.port }`, close: () => server.close() };
}
