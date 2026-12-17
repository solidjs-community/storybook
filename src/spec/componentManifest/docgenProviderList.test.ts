import { join, relative } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SolidComponentMetaProject } from '../../internal/componentManifest/solidComponentMeta/SolidComponentMetaProject';
import { cleanupSpecTempDirs, createSpecTempDir, writeSpecFiles } from '../helpers/tempProject';

import type { DocgenPayload, DocgenProviderInput } from 'storybook/internal/types';

vi.mock('storybook/internal/common', async(importOriginal) => {
    const actual = await importOriginal<typeof import('storybook/internal/common')>();

    return {
        ...actual,
        // Emulates Storybook 11.0.8's list-based createLazyDocgenMiddleware contract.
        createLazyDocgenMiddleware: (({
            createManager,
            extract,
        }: {
            createManager: () => Promise<unknown>;
            extract: (
                manager: unknown,
                inputs: readonly DocgenProviderInput[]
            ) => Promise<PromiseSettledResult<DocgenPayload | undefined>[]>;
        }) => {
            let managerPromise: Promise<unknown> | undefined;

            return (nextDocgen: (inputs: readonly DocgenProviderInput[]) => Promise<PromiseSettledResult<DocgenPayload | undefined>[]>) =>
                async(inputs: readonly DocgenProviderInput[]) => {
                    managerPromise ??= createManager();
                    const manager = await managerPromise;
                    const ours = await extract(manager, inputs);
                    const downstream = await nextDocgen(inputs);

                    return inputs.map((_, index) => {
                        const own = ours[index];
                        const below = downstream[index];

                        if (!own || own.status === 'rejected' || !own.value) {
                            return own?.status === 'rejected' ? own : (below ?? { status: 'fulfilled', value: undefined });
                        }

                        return below?.status === 'fulfilled'
                            ? { status: 'fulfilled', value: { ...below.value, ...own.value } }
                            : (below ?? own);
                    });
                };
        }) as unknown as typeof actual.createLazyDocgenMiddleware,
    };
});

const tempDirs: string[] = [];

afterEach(() => {
    vi.restoreAllMocks();
    cleanupSpecTempDirs(tempDirs);
});

const tsconfig = JSON.stringify({
    compilerOptions: {
        strict: true,
        jsx: 'preserve',
        skipLibCheck: true,
        esModuleInterop: true,
        module: 'ESNext',
        moduleResolution: 'bundler',
        target: 'ES2020',
    },
    include: ['**/*.tsx', '**/*.ts'],
});

function storyInput(dir: string, file: string, title: string, id: string): DocgenProviderInput {
    return {
        entry: {
            type: 'story',
            subtype: 'story',
            id,
            name: 'Primary',
            title,
            importPath: `./${ relative(process.cwd(), join(dir, file)) }`,
            tags: [],
        } as DocgenProviderInput['entry'],
    };
}

describe('createDocgenProvider (list API >= 11.0.8)', () => {
    it('extracts a batch of stories in order, isolates unreadable files, and preloads files once per project', async() => {
        const { createDocgenProvider } = await import('../../internal/componentManifest/docgen/docgen-worker');
        const dir = createSpecTempDir(tempDirs);

        writeSpecFiles(dir, {
            'tsconfig.json': tsconfig,
            'src/Button.tsx': 'export function Button(props: { label: string }) { return null; }',
            'src/Card.tsx': 'export function Card(props: { title: string }) { return null; }',
            'src/Icon.tsx': 'export function Icon(props: { name: string }) { return null; }',
            'src/index.ts': `export * from './Button';\nexport * from './Card';`,
            'Button.stories.tsx': `
                import { Button } from './src';
                import { Icon } from './src/Icon';
                export default { title: 'Example/Button', component: Button, subcomponents: { Icon } };
                export const Primary = {};
            `,
            'Card.stories.tsx': `
                import { Card } from './src';
                export default { title: 'Example/Card', component: Card };
                export const Primary = {};
            `,
        });

        const ensureFilesSpy = vi.spyOn(SolidComponentMetaProject.prototype, 'ensureFiles');
        const nextDocgen = vi.fn(async(inputs: readonly DocgenProviderInput[]) =>
            inputs.map(() => ({ status: 'fulfilled' as const, value: undefined }))
        );
        const provider = (createDocgenProvider()(nextDocgen as never)) as unknown as (
            inputs: readonly DocgenProviderInput[]
        ) => Promise<PromiseSettledResult<DocgenPayload | undefined>[]>;

        expect(await provider([])).toEqual([]);

        const results = await provider([
            storyInput(dir, 'Button.stories.tsx', 'Example/Button', 'example-button--primary'),
            storyInput(dir, 'Missing.stories.tsx', 'Example/Missing', 'example-missing--primary'),
            storyInput(dir, 'Card.stories.tsx', 'Example/Card', 'example-card--primary'),
        ]);

        expect(results).toHaveLength(3);
        expect(results[0]).toMatchObject({
            status: 'fulfilled',
            value: {
                id: 'example-button',
                name: 'Button',
                argTypes: { label: { name: 'label' } },
                subcomponents: { Icon: { name: 'Icon' } },
            },
        });
        expect(results[1]).toEqual({ status: 'fulfilled', value: undefined });
        expect(results[2]).toMatchObject({
            status: 'fulfilled',
            value: {
                id: 'example-card',
                name: 'Card',
                argTypes: { title: { name: 'title' } },
            },
        });

        // Preloading the batch adds both resolved entry files (`src/index.ts` and `src/Icon.tsx`) in one project call.
        expect(ensureFilesSpy).toHaveBeenCalledTimes(1);
        expect(ensureFilesSpy.mock.calls[0]?.[0]).toEqual([
            join(dir, 'src/index.ts'),
            join(dir, 'src/Icon.tsx'),
        ]);
    });
});
