import { join, relative } from 'node:path';
import { getComponentIdFromEntry } from 'storybook/internal/common';
import { stripHoles } from 'storybook/internal/docs-tools';
import { dedent } from 'ts-dedent';
import { afterEach, describe, expect, it } from 'vitest';

import { experimental_storyDocsProvider } from '../../internal/componentManifest/docgen/storyDocsProvider';
import { cleanupSpecTempDirs, createSpecTempDir, writeSpecFiles } from '../helpers/tempProject';

import type { IndexEntry, Options } from 'storybook/internal/types';

const tempDirs: string[] = [];

afterEach(() => {
    cleanupSpecTempDirs(tempDirs);
});

const BUTTON = 'export const Button = (props: { label?: string; size?: string; onClick?: () => void }) => <button>{props.label}</button>;';

function storyEntry(storyPath: string, title = 'Example/Button'): IndexEntry {
    return {
        type: 'story',
        subtype: 'story',
        id: `${ title.toLowerCase().replace('/', '-') }--primary`,
        name: 'Primary',
        title,
        importPath: `./${ relative(process.cwd(), storyPath) }`,
        tags: [],
    } as IndexEntry;
}

/** Story docs for `Button.stories.tsx` in a temp project made of `files`. */
async function storyDocs(files: Record<string, string>) {
    const dir = createSpecTempDir(tempDirs);

    writeSpecFiles(dir, { 'package.json': JSON.stringify({ name: 'my-app', private: true }), ...files });

    const provider = await experimental_storyDocsProvider({ extract: async() => undefined }, {} as Options);

    return provider.extract({ entry: storyEntry(join(dir, 'Button.stories.tsx')) });
}

describe('experimental_storyDocsProvider', () => {
    it('delegates non-story entries and exposes its printer module', async() => {
        const downstream = { id: 'other', name: 'Other', path: 'other', stories: {} };
        const provider = await experimental_storyDocsProvider({ extract: async() => downstream }, {} as Options);
        const entry = storyEntry('not-a-story.ts');

        expect(await provider.extract({ entry })).toEqual(downstream);
        expect(provider.printHole).toMatch(/register-print-hole\.(?:ts|js)$/);
    });

    it('merges extracted story docs with the downstream provider and falls back on a missing file', async() => {
        const dir = createSpecTempDir(tempDirs);
        writeSpecFiles(dir, {
            'package.json': JSON.stringify({ name: 'my-app', private: true }),
            'Button.stories.tsx': `export default { title: 'Example/Button' };\nexport const Primary = {};`,
        });
        const downstream = { id: 'downstream', name: 'Downstream', path: 'other', import: 'downstream import', stories: {} };
        const provider = await experimental_storyDocsProvider({ extract: async() => downstream }, {} as Options);

        const merged = await provider.extract({ entry: storyEntry(join(dir, 'Button.stories.tsx')) });
        expect(merged).toMatchObject({ id: 'example-button', import: 'downstream import' });
        expect(merged?.stories['example-button--primary']).toBeDefined();
        expect(await provider.extract({ entry: storyEntry(join(dir, 'missing.stories.tsx')) })).toEqual(downstream);
    });

    it('warns about arg values that read names the snippet does not hold', async() => {
        const payload = await storyDocs({
            'Button.stories.tsx': `
                import { Button } from './Button';

                export default { title: 'Example/Button', component: Button };

                const prefix = 'Hi';
                const label = prefix + '!';

                export const Local = { args: { label } };
                export const SelfContained = { args: { label: 'Hi' } };
            `,
        });

        expect(payload?.stories['example-button--local']).toEqual({
            id: 'example-button--local',
            name: 'Local',
            snippet: `const Local = () => <Button label={prefix + '!'} />;`,
            template: expect.any(Array),
            warning: 'Incomplete snippet: `prefix` could not be resolved statically.',
        });
        expect(payload?.stories['example-button--self-contained']).toEqual({
            id: 'example-button--self-contained',
            name: 'Self Contained',
            snippet: 'const SelfContained = () => <Button label="Hi" />;',
            template: expect.any(Array),
        });
    });

    it('imports the components and the arg values the snippets name, and reads story summaries', async() => {
        const payload = await storyDocs({
            'Button.tsx': BUTTON,
            'handlers.ts': dedent`
                const track = (event: string) => console.log(event);
                export const onGo = () => track('go');
            `,
            'Button.stories.tsx': dedent`
                import { Button } from './Button';
                import { onGo } from './handlers';

                export default { title: 'Example/Button', component: Button };

                /**
                 * A button that starts something.
                 * @summary Starts something.
                 */
                export const Go = { args: { label: 'Go', onClick: onGo } };
            `,
        });

        expect(payload?.import).toBe(dedent`
            import { Button } from './Button';
            import { onGo } from './handlers';
        `);
        expect(payload?.stories['example-button--go']).toEqual({
            id: 'example-button--go',
            name: 'Go',
            description: 'A button that starts something.',
            summary: 'Starts something.',
            snippet: 'const Go = () => <Button label="Go" onClick={onGo} />;',
            template: expect.any(Array),
        });
    });

    it('resolves args and stories other files and local aliases hold', async() => {
        const payload = await storyDocs({
            'Button.tsx': BUTTON,
            'Base.stories.tsx': dedent`
                import { Button } from './Button';

                export default { component: Button };
                export const Primary = { args: { label: 'Shared', size: 'lg' } };
            `,
            'Button.stories.tsx': dedent`
                import { Button } from './Button';
                import { Primary as Base } from './Base.stories';

                export default { title: 'Example/Button', component: Button };

                export const Derived = { args: { ...Base.args, label: 'Mine' } };

                const Impl = () => <Button label="Alias" />;
                export const Alias = Impl;
            `,
        });

        expect(payload?.stories['example-button--derived']).toEqual({
            id: 'example-button--derived',
            name: 'Derived',
            snippet: 'const Derived = () => <Button label="Mine" size="lg" />;',
            template: expect.any(Array),
        });
        expect(payload?.stories['example-button--alias']).toEqual({
            id: 'example-button--alias',
            name: 'Alias',
            snippet: 'const Alias = () => <Button label="Alias" />;',
            template: expect.any(Array),
        });
    });

    describe('imports a component by its package name when the package is importable', () => {
        const files = (pkg: Record<string, unknown>) => ({
            'package.json': JSON.stringify(pkg),
            'Button.tsx': BUTTON,
            'handlers.ts': 'export const onGo = () => {};',
            'Button.stories.tsx': dedent`
                import { Button } from './Button';
                import { onGo } from './handlers';

                export default { title: 'Example/Button', component: Button };
                export const Primary = { args: { onClick: onGo } };
            `,
        });

        it.each([
            ['a public package', { name: '@acme/ui' }],
            ['a private package with a main entry', { name: '@acme/ui', private: true, main: './src/index.ts' }],
            ['a private package that exports its root', { name: '@acme/ui', private: true, exports: { '.': './src/index.ts' } }],
        ])('%s', async(_, pkg) => {
            const payload = await storyDocs(files(pkg));

            // Arg values keep the module the story imports them from.
            expect(payload?.import).toBe(dedent`
                import { Button } from '@acme/ui';
                import { onGo } from './handlers';
            `);
        });

        it.each([
            ['a private app package', { name: 'my-app', private: true }],
            ['a private package that exports only subpaths', { name: '@acme/ui', private: true, exports: { './components/*': './src/components/*.tsx' } }],
        ])('keeps the story import for %s', async(_, pkg) => {
            const payload = await storyDocs(files(pkg));

            expect(payload?.import).toBe(dedent`
                import { Button } from './Button';
                import { onGo } from './handlers';
            `);
        });
    });

    it('serves each snippet with the template it is printed from', async() => {
        const payload = await storyDocs({
            'Button.tsx': BUTTON,
            'Button.stories.tsx': dedent`
                import { Button } from './Button';

                export default { title: 'Example/Button', component: Button };

                export const Primary = { args: { label: 'Go' } };
            `,
        });
        const story = payload?.stories['example-button--primary'];

        expect(story?.snippet).toBe('const Primary = () => <Button label="Go" />;');
        expect(story?.template && stripHoles(story.template)).toBe(story?.snippet);
        expect(story?.template).toContainEqual({ kind: 'attr', arg: 'label', text: ' label="Go"', space: ' ' });
    });

    it('matches the component by title when meta has no component, like React', async() => {
        const payload = await storyDocs({
            // The component lives in its own publishable package; the story file's app package is private.
            'ui/package.json': JSON.stringify({ name: '@acme/ui' }),
            'ui/Button.tsx': BUTTON,
            'Button.stories.tsx': dedent`
                import { Button } from './ui/Button';

                export default { title: 'Example/Button' };

                export const Primary = { render: () => <Button label="Go" /> };
            `,
        });

        // The package name comes from the matched component's file.
        expect(payload?.import).toBe(`import { Button } from '@acme/ui';`);
    });

    it('takes the component id and name from the entry the way React does', async() => {
        const dir = createSpecTempDir(tempDirs);

        writeSpecFiles(dir, {
            'package.json': JSON.stringify({ name: 'my-app', private: true }),
            'Button.stories.tsx': `export default { title: 'Example/Fancy Button' };\nexport const Primary = {};`,
        });

        const options = { presets: { apply: async() => ({}) } } as unknown as Options;
        const provider = await experimental_storyDocsProvider({ extract: async() => undefined }, options);
        const entry = { ...storyEntry(join(dir, 'Button.stories.tsx'), 'Example/Fancy Button'), id: '--primary' };
        const payload = await provider.extract({ entry });

        expect(payload).toMatchObject({ id: getComponentIdFromEntry(entry), name: 'FancyButton' });
    });
});
