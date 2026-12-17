/**
 * Headless docgen checks for examples/lab scenarios.
 *
 * `experimental_manifests` is an empty stub under the docgen server (Storybook 11).
 * Live extract goes through the docgen provider; the static build writes
 * `storybook-static/services/core/docgen/*.json`.
 *
 * Run from repo root: bun run check-docgen
 * Or here: bun run check-docgen
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createDocgenProvider } from 'storybook-solidjs-vite/internal/docgen-worker';
import { internal_getArgTypesData } from 'storybook-solidjs-vite/renderer';

const root = process.cwd();
const builtDocgenDir = path.join(root, 'storybook-static/services/core/docgen');

interface DocgenProp {
    name?: string;
    type?: { name?: string; raw?: string } | string;
    required?: boolean;
    if?: { arg: string; eq?: unknown };
}

interface DocgenPayload {
    id?: string;
    name?: string;
    path?: string;
    error?: { name: string; message: string };
    argTypes?: Record<string, unknown>;
    reactComponentMeta?: {
        displayName?: string;
        exportName?: string;
        props?: Record<string, DocgenProp>;
    };
}

interface Scenario {
    label: string;
    storyImportPath: string;
    storyId: string;
    storyTitle: string;
    storyName: string;
    componentFilePath: string;
    componentExportName: string;
    expectedProps: string[];
    absentProps?: string[];
    expectedArgTypes?: Record<string, string>;
    assert?: (props: Record<string, DocgenProp>) => void;
}

const scenarios: Scenario[] = [
    {
        label: 'Callout (type matrix)',
        storyImportPath: 'src/scenarios/all-types/Callout.stories.ts',
        storyId: 'docgen-all-types--default',
        storyTitle: 'Docgen/All types',
        storyName: 'Default',
        componentFilePath: 'src/scenarios/all-types/Callout.tsx',
        componentExportName: 'Callout',
        expectedProps: [
            'label',
            'count',
            'enabled',
            'size',
            'tone',
            'accentColor',
            'dueDate',
            'tags',
            'meta',
            'onPress',
            'appearance',
            'padding',
            'transparent',
            'id',
            'class',
            'title',
            'tabIndex',
            'aria-label',
        ],
        expectedArgTypes: {
            label: 'string',
            count: 'number',
            enabled: 'boolean',
            size: 'enum',
            tone: 'enum',
            appearance: 'enum',
            padding: 'number',
            transparent: 'boolean',
        },
    },
    {
        label: 'Card (discriminated union)',
        storyImportPath: 'src/scenarios/discriminated-union/Card.stories.ts',
        storyId: 'docgen-discriminated-union--default',
        storyTitle: 'Docgen/Discriminated union',
        storyName: 'Default',
        componentFilePath: 'src/scenarios/discriminated-union/Card.tsx',
        componentExportName: 'Card',
        expectedProps: ['variant', 'padding', 'transparent'],
        assert(props) {
            const padding = props['padding'];

            if (padding?.if?.arg !== 'variant' || padding.if.eq !== 'solid') {
                fail('Card.padding missing auto-if { variant: solid }');
            }
        },
    },
    {
        label: 'Button (HTMLAttributes filter)',
        storyImportPath: 'src/scenarios/html-attributes/Button.stories.ts',
        storyId: 'docgen-html-attributes--default',
        storyTitle: 'Docgen/HTML attributes',
        storyName: 'Default',
        componentFilePath: 'src/scenarios/html-attributes/Button.tsx',
        componentExportName: 'Button',
        expectedProps: ['label', 'class', 'style'],
        absentProps: ['onClick', 'dir', 'contenteditable', 'accesskey', 'inputmode', 'id', 'aria-label', 'tabindex'],
    },
    {
        label: 'Panel (JSX directives)',
        storyImportPath: 'src/scenarios/jsx-directives/Panel.stories.ts',
        storyId: 'docgen-jsx-directives--default',
        storyTitle: 'Docgen/JSX directives',
        storyName: 'Default',
        componentFilePath: 'src/scenarios/jsx-directives/Panel.tsx',
        componentExportName: 'Panel',
        expectedProps: ['title'],
        absentProps: ['use:clickOutside', 'prop:value'],
    },
    {
        label: 'PickedButton (Pick utility)',
        storyImportPath: 'src/scenarios/utility-types/PickedButton.stories.ts',
        storyId: 'docgen-utility-types--default',
        storyTitle: 'Docgen/Utility types',
        storyName: 'Default',
        componentFilePath: 'src/scenarios/utility-types/PickedButton.tsx',
        componentExportName: 'PickedButton',
        expectedProps: ['label', 'size'],
    },
    {
        label: 'Package Button (@design-system/button)',
        storyImportPath: 'src/scenarios/package-import/Button.stories.ts',
        storyId: 'docgen-package-import--default',
        storyTitle: 'Docgen/Package import',
        storyName: 'Default',
        componentFilePath: 'node_modules/@design-system/button/index.tsx',
        componentExportName: 'Button',
        expectedProps: ['label', 'size'],
    },
    {
        label: 'Chip (barrel and directory index)',
        storyImportPath: 'src/scenarios/barrel-import/Chip.stories.ts',
        storyId: 'docgen-barrel-import--default',
        storyTitle: 'Docgen/Barrel import',
        storyName: 'Default',
        componentFilePath: 'src/scenarios/barrel-import/components/index.ts',
        componentExportName: 'Chip',
        expectedProps: ['label', 'tone'],
    },
];

function argTypeName(type: unknown): string | undefined {
    if (type && typeof type === 'object' && 'name' in type && typeof type.name === 'string') {
        return type.name;
    }

    return undefined;
}

function assertArgTypeNames(scenario: Scenario, argTypes: Record<string, unknown> | undefined) {
    if (!scenario.expectedArgTypes) {
        return;
    }

    for (const [name, expected] of Object.entries(scenario.expectedArgTypes)) {
        const argType = argTypes?.[name] as { type?: unknown } | undefined;
        const actual = argTypeName(argType?.type);

        if (typeof argType?.type === 'string') {
            fail(`${ scenario.label }: argTypes.${ name }.type is the string "${ argType.type }" — Controls need { name: '${ expected }' }, not a string`);
        }

        if (actual !== expected) {
            fail(`${ scenario.label }: argTypes.${ name }.type is ${ JSON.stringify(argType?.type) }, expected { name: '${ expected }' }`);
        }
    }
}

function fail(message: string): never {
    console.error(`FAIL: ${ message }`);
    process.exit(1);
}

function ok(message: string) {
    console.log(`OK  ${ message }`);
}

function payloadProps(payload: DocgenPayload): Record<string, DocgenProp> {
    if (payload.reactComponentMeta?.props) {
        return payload.reactComponentMeta.props;
    }

    return Object.fromEntries(
        Object.keys(payload.argTypes ?? {}).map(name => [name, { name }])
    );
}

const nextDocgen = (inputs: unknown) => (
    Array.isArray(inputs)
        ? inputs.map(() => ({ status: 'fulfilled' as const, value: undefined }))
        : undefined
);
const extractDocgen = await createDocgenProvider()(nextDocgen as never);

function assertScenarioPayload(scenario: Scenario, payload: DocgenPayload | undefined) {
    if (!payload) {
        fail(`${ scenario.label }: docgen provider returned nothing`);
    }

    if (payload.error) {
        fail(`${ scenario.label }: ${ payload.error.name }: ${ payload.error.message }`);
    }

    const props = payloadProps(payload);
    const propNames = Object.keys(props);

    for (const expected of scenario.expectedProps) {
        if (!propNames.includes(expected)) {
            fail(`${ scenario.label }: missing prop "${ expected }" (got: ${ propNames.join(', ') || 'none' })`);
        }
    }

    for (const absent of scenario.absentProps ?? []) {
        if (propNames.includes(absent)) {
            fail(`${ scenario.label }: unexpected prop "${ absent }" (got: ${ propNames.join(', ') })`);
        }
    }

    scenario.assert?.(props);
    assertArgTypeNames(scenario, payload.argTypes);
    ok(`${ scenario.label } → docgen props: ${ propNames.join(', ') }`);
}

function entryForScenario(scenario: Scenario) {
    return {
        entry: {
            id: scenario.storyId,
            title: scenario.storyTitle,
            name: scenario.storyName,
            importPath: scenario.storyImportPath,
            type: 'story' as const,
            subtype: 'story' as const,
        },
    };
}

async function checkDocgenProviders(list: Scenario[]) {
    const common = await import('storybook/internal/common');
    const usesListProvider = 'forEachInput' in common;

    if (usesListProvider) {
        const results = await (extractDocgen as unknown as (
            inputs: ReturnType<typeof entryForScenario>[]
        ) => Promise<PromiseSettledResult<DocgenPayload | undefined>[]>)(list.map(entryForScenario));

        return list.map((scenario, index) => {
            const result = results[index];

            if (!result) {
                fail(`${ scenario.label }: docgen provider returned no result entry`);
            }

            if (result.status === 'rejected') {
                fail(`${ scenario.label }: docgen provider rejected: ${ String(result.reason) }`);
            }

            return result.value;
        });
    }

    return Promise.all(
        list.map(scenario => (extractDocgen as unknown as (
            input: ReturnType<typeof entryForScenario>
        ) => Promise<DocgenPayload | undefined>)(entryForScenario(scenario)))
    );
}

async function checkArgTypesScenario(scenario: Scenario) {
    const argTypes = await internal_getArgTypesData(null, {
        // addon-vitest passes absolute paths; relative ones resolve against the repo root, not the lab.
        componentFilePath: path.join(root, scenario.componentFilePath),
        componentExportName: scenario.componentExportName,
    });

    if (!argTypes || Object.keys(argTypes).length === 0) {
        fail(`${ scenario.label }: internal_getArgTypesData returned no argTypes`);
    }

    for (const expected of scenario.expectedProps) {
        if (!(expected in argTypes)) {
            fail(`${ scenario.label }: argTypes missing "${ expected }" (got: ${ Object.keys(argTypes).join(', ') })`);
        }
    }

    for (const absent of scenario.absentProps ?? []) {
        if (absent in argTypes) {
            fail(`${ scenario.label }: argTypes unexpected "${ absent }" (got: ${ Object.keys(argTypes).join(', ') })`);
        }
    }

    assertArgTypeNames(scenario, argTypes);
    ok(`${ scenario.label } → argTypes: ${ Object.keys(argTypes).join(', ') }`);
}

function loadBuiltPayloads(): DocgenPayload[] {
    if (!existsSync(builtDocgenDir)) {
        return [];
    }

    return readdirSync(builtDocgenDir)
        .filter(file => file.endsWith('.json'))
        .flatMap((file) => {
            const raw = JSON.parse(readFileSync(path.join(builtDocgenDir, file), 'utf8')) as {
                components?: Record<string, DocgenPayload>;
            };

            return Object.values(raw.components ?? {});
        });
}

function checkBuiltSnapshots() {
    if (!existsSync(builtDocgenDir)) {
        fail(`missing ${ path.relative(root, builtDocgenDir) } — run: bun run build-storybook`);
    }

    const payloads = loadBuiltPayloads();

    if (payloads.length === 0) {
        fail('built docgen snapshots contain no components');
    }

    for (const scenario of scenarios) {
        const componentId = scenario.storyId.split('--')[0] ?? '';
        const entry = payloads.find(payload =>
            payload.id === componentId
            || payload.path?.includes(scenario.storyImportPath)
        );

        if (!entry) {
            fail(`${ scenario.label }: no built docgen snapshot (ids: ${ payloads.map(payload => payload.id).join(', ') || 'none' })`);
        }

        const props = payloadProps(entry);
        const propNames = Object.keys(props);

        for (const expected of scenario.expectedProps) {
            if (!propNames.includes(expected)) {
                fail(`${ scenario.label }: built snapshot missing "${ expected }" (got: ${ propNames.join(', ') || 'none' })`);
            }
        }

        for (const absent of scenario.absentProps ?? []) {
            if (propNames.includes(absent)) {
                fail(`${ scenario.label }: built snapshot unexpected "${ absent }" (got: ${ propNames.join(', ') })`);
            }
        }

        scenario.assert?.(props);
        ok(`${ scenario.label } → built snapshot props: ${ propNames.join(', ') }`);
    }
}

console.log('Docgen lab — provider + argTypes checks\n');

const providerPayloads = await checkDocgenProviders(scenarios);

for (const [index, scenario] of scenarios.entries()) {
    assertScenarioPayload(scenario, providerPayloads[index]);
    await checkArgTypesScenario(scenario);
    console.log('');
}

if (process.argv.includes('--skip-built')) {
    console.log('Skipping built snapshots (`--skip-built`)');
}
else {
    console.log('Built docgen snapshots\n');
    checkBuiltSnapshots();
}

console.log('\nVisual checks while `bun run storybook` is running:');
console.log('  • Docgen/* → Controls + Docs props table');
