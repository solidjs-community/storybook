import { join, relative } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { createDocgenManager, extractDocgen } from '../../internal/componentManifest/docgen/docgen-worker';
import { cleanupSpecTempDirs, createSpecTempDir, writeSpecFiles } from '../helpers/tempProject';

import type { DocgenProviderInput } from 'storybook/internal/types';

const tempDirs: string[] = [];

afterEach(() => {
    cleanupSpecTempDirs(tempDirs);
});

const tsconfig = JSON.stringify({
    compilerOptions: {
        strict: true,
        jsx: 'preserve',
        skipLibCheck: true,
        module: 'ESNext',
        moduleResolution: 'bundler',
        target: 'ES2020',
    },
    include: ['**/*.ts', '**/*.tsx'],
});

const story = (importLine: string, component: string) => `
    ${ importLine }

    export default { title: 'Example/${ component }', component: ${ component } };

    export const Primary = { args: {} };
`;

const entryFor = (dir: string, name: string) => ({
    type: 'story',
    subtype: 'story',
    id: `example-${ name.toLowerCase() }--primary`,
    name: 'Primary',
    title: `Example/${ name }`,
    importPath: `./${ relative(process.cwd(), join(dir, `${ name }.stories.tsx`)) }`,
    tags: [],
}) as DocgenProviderInput['entry'];

/**
 * Asks for the docs of `name` until `isReady` accepts them or the time is up. The worker learns of
 * an edit from the file watcher, which reports after the write returns, so one ask can be too early.
 */
async function docgenUntil(
    manager: ReturnType<typeof createDocgenManager>,
    dir: string,
    name: string,
    isReady: (propNames: string[], error: string | undefined) => boolean
) {
    const deadline = Date.now() + 3000;

    while (true) {
        const payload = await extractDocgen(manager, { entry: entryFor(dir, name) });
        const propNames = Object.keys(payload?.argTypes ?? {});

        if (isReady(propNames, payload?.error?.name) || Date.now() > deadline) {
            return { propNames, error: payload?.error?.name };
        }

        await new Promise(resolve => setTimeout(resolve, 50));
    }
}

describe('docgen worker manager', () => {
    it('picks up an edit to a types file the component imports', async() => {
        const dir = createSpecTempDir(tempDirs);

        writeSpecFiles(dir, {
            'tsconfig.json': tsconfig,
            'types.ts': 'export interface ButtonProps { label: string }',
            'Button.tsx': `
                import type { ButtonProps } from './types';

                export function Button(props: ButtonProps) {
                    return null;
                }
            `,
            'Button.stories.tsx': story(`import { Button } from './Button';`, 'Button'),
        });

        const manager = createDocgenManager();

        try {
            const before = await docgenUntil(manager, dir, 'Button', propNames => propNames.length > 0);

            expect(before.propNames).toEqual(['label']);

            writeSpecFiles(dir, {
                'types.ts': 'export interface ButtonProps { label: string; size?: number }',
            });

            const after = await docgenUntil(manager, dir, 'Button', propNames => propNames.length > 1);

            expect(after.propNames).toEqual(['label', 'size']);
        }
        finally {
            manager.dispose();
        }
    });

    it('finds a component added to a barrel between the story and the component', async() => {
        const dir = createSpecTempDir(tempDirs);

        writeSpecFiles(dir, {
            'tsconfig.json': tsconfig,
            'src/c/atoms/Button.tsx': 'export function Button(props: { label: string }) { return null; }',
            'src/c/atoms/index.ts': `export { Button } from './Button';`,
            'src/c/index.ts': `export * from './atoms';`,
            'Button.stories.tsx': story(`import { Button } from './src/c';`, 'Button'),
        });

        const manager = createDocgenManager();

        try {
            const before = await docgenUntil(manager, dir, 'Button', propNames => propNames.length > 0);

            expect(before.propNames).toEqual(['label']);

            writeSpecFiles(dir, {
                'src/c/atoms/Card.tsx': 'export function Card(props: { title: string }) { return null; }',
                'src/c/atoms/index.ts': `export { Button } from './Button';\nexport { Card } from './Card';`,
                'Card.stories.tsx': story(`import { Card } from './src/c';`, 'Card'),
            });

            const after = await docgenUntil(manager, dir, 'Card', (_propNames, error) => !error);

            expect(after).toEqual({ propNames: ['title'], error: undefined });
        }
        finally {
            manager.dispose();
        }
    });
});
