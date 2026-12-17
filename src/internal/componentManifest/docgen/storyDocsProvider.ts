import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    createDocsModuleResolver,
    extractDeclaredSubcomponents,
    getComponentIdFromEntry,
    getStoryImportPathFromEntry,
    STORY_FILE_TEST_REGEXP,
} from 'storybook/internal/common';
import { storyNameFromExport } from 'storybook/internal/csf';
import {
    buildImportStatements,
    createStoryArgsResolver,
    createStoryReferenceResolver,
    extractStoryJSDocInfo,
    loadCsf,
    unresolvedWarning,
} from 'storybook/internal/csf-tools';

import { getCodeSnippet } from '../../codeExamples/generateCodeSnippet';
import { findMatchingComponent, getComponents, getFallbackImport, getImportablePackageName } from '../getComponents';

import { isInputList, mergeDownstream, settleList } from './providerList';

import type { ModuleResolver } from 'storybook/internal/common';
import type { CsfFile, ImportRef } from 'storybook/internal/csf-tools';
import type { StoryDoc, StoryDocsPayload, StoryDocsProviderInput, StoryDocsProviderPreset } from 'storybook/internal/types';

// One instance per process, so the module-resolution cache is shared; each build opens its own.
const openStoryReferences = createStoryReferenceResolver();

function readEntry(entry: StoryDocsProviderInput['entry']) {
    const importPath = getStoryImportPathFromEntry(entry);
    const title = entry.title || 'Component';
    const id = getComponentIdFromEntry(entry);

    return { importPath, title, id };
}

/**
 * Each story's description and summary, plus the fields `snippetOf` adds. A story whose docs throw
 * carries the error instead.
 */
function readStories(csf: CsfFile, snippetOf: (storyExport: string) => Partial<StoryDoc>) {
    return Object.fromEntries(
        Object.entries(csf._stories).map(([storyExport, story]): [string, StoryDoc] => {
            const name = story.name ?? storyNameFromExport(storyExport);

            try {
                const { description, summary } = extractStoryJSDocInfo(csf._storyStatements[storyExport], csf.editor);

                return [story.id, {
                    id: story.id,
                    name,
                    ...(description ? { description } : {}),
                    ...(summary ? { summary } : {}),
                    ...snippetOf(storyExport),
                }];
            }
            catch(error) {
                const err = error instanceof Error ? error : new Error(String(error));

                return [story.id, { id: story.id, name, error: { name: err.name, message: err.message } }];
            }
        })
    );
}

/**
 * Story docs for one CSF file: each story's snippet with its template, description and summary, and
 * the import block core prepends to every snippet.
 */
async function buildStoryDocs(
    importPath: string,
    title: string,
    id: string,
    moduleResolver = createDocsModuleResolver()
): Promise<StoryDocsPayload> {
    const storyPath = join(process.cwd(), importPath);
    const storyFile = readFileSync(storyPath, 'utf8');
    const csf = loadCsf(storyFile, { makeTitle: () => title, fileName: storyPath }).parse();
    const componentName = csf._meta?.component;
    // Like React: without `meta.component` the name is the last title segment, spaces removed.
    const base = { id, name: componentName ?? title.split('/').at(-1)!.replace(/\s+/g, ''), path: importPath };

    const allComponents = await getComponents({
        csf,
        storyFilePath: storyPath,
        additionalComponentNames: extractDeclaredSubcomponents(csf).map(subcomponent => subcomponent.componentName),
        resolver: moduleResolver,
    });
    const component = findMatchingComponent(allComponents, componentName, title);
    const resolver = createStoryArgsResolver(csf, { filePath: storyPath, ...openStoryReferences() });
    const argImports: ImportRef[] = [];
    const stories = readStories(csf, storyExport => {
        const snippet = getCodeSnippet(csf, storyExport, component?.componentName ?? componentName, resolver);
        const warning = unresolvedWarning(snippet.unresolved);

        argImports.push(...snippet.imports);

        // Core keeps the template only under `features.experimentalLiveServerSnippets`.
        return { snippet: snippet.snippet, template: snippet.template, ...(warning ? { warning } : {}) };
    });
    const packageName = getImportablePackageName(component?.path, storyPath);
    // An arg value that kept the name another module gave it only compiles once the import block
    // names that module too. `packageName` rewriting is for the component, so those refs opt out of it.
    const argRefs = argImports.map(ref => ({ ...ref, isPackage: true }));
    const imports = buildImportStatements({ refs: [...allComponents, ...argRefs], ...(packageName ? { packageName } : {}) })
        .join('\n')
        .trim() || getFallbackImport(packageName, componentName);

    return { ...base, ...(imports ? { import: imports } : {}), stories };
}

async function extractStoryDocsSafe(
    input: StoryDocsProviderInput,
    moduleResolver?: ModuleResolver
): Promise<StoryDocsPayload | undefined> {
    const { importPath, title, id } = readEntry(input.entry);

    if (!importPath || !STORY_FILE_TEST_REGEXP.test(importPath)) {
        return undefined;
    }

    try {
        return await buildStoryDocs(importPath, title, id, moduleResolver);
    }
    catch {
        return undefined;
    }
}

// Overloaded across both <11.0.8 (single input) and >=11.0.8 (list of inputs) StoryDocsProvider contracts.
type DualStoryDocsExtract = ((
    input: StoryDocsProviderInput
) => Promise<StoryDocsPayload | undefined>) & ((
    inputs: readonly StoryDocsProviderInput[]
) => Promise<PromiseSettledResult<StoryDocsPayload | undefined>[]>);

export const experimental_storyDocsProvider: StoryDocsProviderPreset = async(next) => {
    const nextExtract = next.extract.bind(next) as DualStoryDocsExtract;
    const extract = (async(
        inputOrInputs: StoryDocsProviderInput | readonly StoryDocsProviderInput[]
    ) => {
        if (isInputList(inputOrInputs)) {
            if (inputOrInputs.length === 0) {
                return [];
            }

            const moduleResolver = createDocsModuleResolver();
            const [downstream, oursList] = await Promise.all([
                settleList(inputOrInputs, inputs => nextExtract(inputs)),
                Promise.all(inputOrInputs.map(input => extractStoryDocsSafe(input, moduleResolver))),
            ]);

            return inputOrInputs.map((_, index) => mergeDownstream(oursList[index], downstream[index]!));
        }

        const ours = await extractStoryDocsSafe(inputOrInputs);
        const downstream = await nextExtract(inputOrInputs);

        if (!ours) {
            return downstream;
        }

        return downstream ? { ...downstream, ...ours } : ours;
    }) as DualStoryDocsExtract;

    return {
        ...next,
        extract,
        printHole: fileURLToPath(import.meta.resolve('storybook-solidjs-vite/renderer/register-print-hole')),
    };
};
