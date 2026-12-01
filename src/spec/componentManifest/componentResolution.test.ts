import ts from '@typescript/typescript6';
import { mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { loadCsf } from 'storybook/internal/csf-tools';
import { afterEach, describe, expect, it } from 'vitest';

import { extractDocgen } from '../../internal/componentManifest/docgen/docgen-worker';
import { getComponents } from '../../internal/componentManifest/getComponents';
import { SolidComponentMetaManager } from '../../internal/componentManifest/solidComponentMeta/SolidComponentMetaManager';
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
        baseUrl: '.',
        paths: { '~/*': ['./src/*'] },
    },
    include: ['**/*.ts', '**/*.tsx'],
});

const buttonSource = `
    interface ButtonProps {
        label: string;
    }

    /** A clickable button. */
    export function Button(props: ButtonProps) {
        return null;
    }
`;

const story = (importLine: string, component = 'Button') => `
    ${ importLine }

    export default { title: 'Example/Button', component: ${ component } };

    export const Primary = { args: { label: 'Click' } };
`;

async function runDocgen(files: Record<string, string>, manager?: SolidComponentMetaManager) {
    const dir = createSpecTempDir(tempDirs);

    writeSpecFiles(dir, { 'tsconfig.json': tsconfig, ...files });

    return { dir, ...(await extract(dir, manager)) };
}

async function extract(dir: string, manager = new SolidComponentMetaManager(ts)) {
    const entry = {
        type: 'story',
        subtype: 'story',
        id: 'example-button--primary',
        name: 'Primary',
        title: 'Example/Button',
        importPath: `./${ relative(process.cwd(), join(dir, 'Button.stories.tsx')) }`,
        tags: [],
    } as DocgenProviderInput['entry'];

    try {
        return { manager, payload: await extractDocgen(manager, { entry }) };
    }
    finally {
        manager.dispose();
    }
}

/** What Controls read: the props of the component, whatever file the story imported it from. */
const propNames = (payload: Awaited<ReturnType<typeof runDocgen>>['payload']) => (
    Object.keys(payload?.argTypes ?? {})
);

describe('component lookup for docgen', () => {
    it.each([
        ['a directory index', {
            'src/components/Button/index.tsx': buttonSource,
        }, `import { Button } from './src/components/Button';`],
        ['a barrel that re-exports by name', {
            'src/components/Button.tsx': buttonSource,
            'src/components/index.ts': `export { Button } from './Button';`,
        }, `import { Button } from './src/components';`],
        ['a barrel that re-exports everything', {
            'src/components/Button.tsx': buttonSource,
            'src/components/index.ts': `export * from './Button';`,
        }, `import { Button } from './src/components';`],
        ['a tsconfig paths alias', {
            'src/components/Button.tsx': buttonSource,
        }, `import { Button } from '~/components/Button';`],
        ['a .js specifier for a .tsx file', {
            'src/components/Button.tsx': buttonSource,
        }, `import { Button } from './src/components/Button.js';`],
        ['a default export written as an identifier', {
            'src/components/Button.tsx': `${ buttonSource.replace('export function', 'function') }\nexport default Button;`,
        }, `import Button from './src/components/Button';`],
        ['an export list', {
            'src/components/Button.tsx': `${ buttonSource.replace('export function', 'function') }\nexport { Button };`,
        }, `import { Button } from './src/components/Button';`],
    ])('documents a component imported through %s', async(_name, files, importLine) => {
        const { payload } = await runDocgen({ ...files, 'Button.stories.tsx': story(importLine) });

        expect(payload?.error).toBeUndefined();
        expect(propNames(payload)).toEqual(['label']);
        expect(payload).toMatchObject({ description: 'A clickable button.' });
    });

    it('documents a component a barrel renames', async() => {
        const { payload } = await runDocgen({
            'src/components/Button.tsx': buttonSource,
            'src/components/index.ts': `export { Button as Btn } from './Button';`,
            'Button.stories.tsx': story(`import { Btn } from './src/components';`, 'Btn'),
        });

        expect(payload?.error).toBeUndefined();
        expect(propNames(payload)).toEqual(['label']);
    });

    it('reports the file that declares a component a barrel forwards', async() => {
        const { payload } = await runDocgen({
            'src/components/Button.tsx': buttonSource,
            'src/components/index.ts': `export { Button } from './Button';`,
            'Button.stories.tsx': story(`import { Button } from './src/components';`),
        });

        expect(payload).toMatchObject({
            reactComponentMeta: { filePath: expect.stringMatching(/src[\\/]components[\\/]Button\.tsx$/) },
        });
    });

    it('reads the default props of a component a barrel forwards from the file that declares it', async() => {
        const { payload } = await runDocgen({
            'src/components/Button.tsx': `
                interface ButtonProps { label?: string }

                export function Button({ label = 'Default label' }: ButtonProps) {
                    return null;
                }
            `,
            'src/components/index.ts': `// A barrel whose text is shorter than the component's, so a wrong source file shows.\nexport { Button } from './Button';`,
            'Button.stories.tsx': story(`import { Button } from './src/components';`),
        });

        expect(payload?.argTypes?.['label']).toMatchObject({ table: { defaultValue: { summary: `'Default label'` } } });
    });

    it('picks up an edit to the file a barrel forwards the component from', async() => {
        const dir = createSpecTempDir(tempDirs);
        const component = join(dir, 'src/components/Button.tsx');
        const manager = new SolidComponentMetaManager(ts);

        writeSpecFiles(dir, {
            'tsconfig.json': tsconfig,
            'src/components/Button.tsx': buttonSource,
            'src/components/index.ts': `export { Button } from './Button';`,
            'Button.stories.tsx': story(`import { Button } from './src/components';`),
        });

        const entry = {
            type: 'story',
            subtype: 'story',
            id: 'example-button--primary',
            name: 'Primary',
            title: 'Example/Button',
            importPath: `./${ relative(process.cwd(), join(dir, 'Button.stories.tsx')) }`,
            tags: [],
        } as DocgenProviderInput['entry'];

        try {
            const before = await extractDocgen(manager, { entry });

            expect(propNames(before)).toEqual(['label']);

            writeFileSync(component, buttonSource.replace('label: string;', 'label: string;\n        size?: number;'));

            const later = new Date(Date.now() + 5000);

            utimesSync(component, later, later);

            expect(propNames(await extractDocgen(manager, { entry }))).toEqual(['label', 'size']);
        }
        finally {
            manager.dispose();
        }
    });

    it('documents a package that ships only declarations', async() => {
        const dir = createSpecTempDir(tempDirs);
        const pkg = join(dir, 'node_modules/@acme/ui');

        mkdirSync(join(pkg, 'dist'), { recursive: true });
        writeSpecFiles(dir, {
            'tsconfig.json': tsconfig,
            'node_modules/@acme/ui/package.json': JSON.stringify({
                name: '@acme/ui',
                version: '1.0.0',
                main: './dist/index.js',
                types: './dist/index.d.ts',
            }),
            'node_modules/@acme/ui/dist/index.js': 'export function Button() { return null; }',
            'node_modules/@acme/ui/dist/index.d.ts': `
                /** A clickable button. */
                export declare function Button(props: { label: string }): null;
            `,
            'Button.stories.tsx': story(`import { Button } from '@acme/ui';`),
        });

        const { payload } = await extract(dir);

        expect(payload?.error).toBeUndefined();
        expect(propNames(payload)).toEqual(['label']);
    });

    it('still reports a missing component file', async() => {
        const { payload } = await runDocgen({
            'Button.stories.tsx': story(`import { Button } from './src/components/Missing';`),
        });

        expect(payload).toMatchObject({ error: { name: 'No component import found' } });
    });
});

describe('component lookup in getComponents', () => {
    it('gives no path to an import that resolves to an asset', async() => {
        const dir = createSpecTempDir(tempDirs);
        const storyFilePath = join(dir, 'Icon.stories.tsx');
        const source = `
            import Icon from './icon.svg';

            export default { title: 'Example/Icon', component: Icon };

            export const Primary = {};
        `;

        writeSpecFiles(dir, { 'icon.svg': '<svg />', 'Icon.stories.tsx': source });

        const csf = loadCsf(source, { makeTitle: () => 'Example/Icon', fileName: storyFilePath }).parse();
        const [icon] = await getComponents({ csf, storyFilePath });

        expect(icon).toMatchObject({ componentName: 'Icon', importId: './icon.svg' });
        expect(icon?.path).toBeUndefined();
    });
});
