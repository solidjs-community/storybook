import ts from '@typescript/typescript6';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
	componentPathFromStory,
	createDocsModuleResolver,
	createLazyDocgenMiddleware,
	extractDeclaredSubcomponents,
	getComponentIdFromEntry,
	getStoryImportPathFromEntry,
} from 'storybook/internal/common';
import {
	buildImportStatements,
	extractComponentDescription,
	extractDescription,
	loadCsf,
	storyShapeError,
} from 'storybook/internal/csf-tools';

import { collectCsfArgNames } from '../collectCsfArgNames';
import {
	findExactComponentMatch,
	findMatchingComponent,
	getComponents,
	getFallbackImport,
	getImportablePackageName,
} from '../getComponents';
import { SolidComponentMetaManager } from '../solidComponentMeta/SolidComponentMetaManager';
import { solidComponentDocToArgTypesData } from '../toDocgenInfo';

import { isInputList } from './providerList';

import type { ModuleResolver } from 'storybook/internal/common';
import type { CsfFile } from 'storybook/internal/csf-tools';
import type {
	DocgenError,
	DocgenMiddleware,
	DocgenPayload,
	DocgenProviderInput,
	DocgenSubcomponent,
} from 'storybook/internal/types';
import type { ComponentRef, SolidComponentDoc } from '../types';

function readEntry(entry: DocgenProviderInput['entry']) {
	const importPath = getStoryImportPathFromEntry(entry);
	const title = entry.title || 'Component';
	const id = getComponentIdFromEntry(entry);

	return { importPath, title, id };
}

/**
 * A subcomponent's import, as React builds it: by the package name of the documented component
 * when that package is importable, else as the story imports it.
 */
function subcomponentImport(component: ComponentRef, packageName: string | undefined) {
	return buildImportStatements({ refs: [component], ...(packageName ? { packageName } : {}) })
		.join('\n')
		.trim() || getFallbackImport(packageName, component.componentName);
}

function docPayload(
	doc: SolidComponentDoc | undefined,
	component: ComponentRef | undefined,
	options: { metaJsDoc?: string | undefined; name?: string; sourceImport?: string } = {}
): DocgenSubcomponent | undefined {
	const { metaJsDoc, sourceImport } = options;
	const name = options.name ?? component?.componentName ?? doc?.exportName;
	const path = component?.path ?? doc?.filePath;

	if (!name || !path) {
		return undefined;
	}

	const argTypes = doc ? solidComponentDocToArgTypesData(doc) : undefined;
	// Same precedence as React: the meta docblock wins over the component's own JSDoc.
	const { description, summary, jsDocTags } = extractComponentDescription(
		metaJsDoc,
		doc?.description,
		doc?.jsDocTags
	);

	return {
		name,
		path,
		jsDocTags,
		renderer: 'solid',
		...(sourceImport ? { import: sourceImport } : {}),
		...(description ? { description } : {}),
		...(summary ? { summary } : {}),
		...(argTypes ? { argTypes } : {}),
		...(doc ? { reactComponentMeta: { ...doc, filePath: relative(process.cwd(), doc.filePath) } } : {}),
	};
}

/** React's `error` payload for a story file whose component cannot be documented. */
function missingComponentPayload(options: {
	id: string;
	title: string;
	storyFilePath: string;
	storyFile: string;
	csf: CsfFile;
}): DocgenPayload {
	const { id, title, storyFilePath, storyFile, csf } = options;
	const componentName = csf._meta?.component;
	const error: DocgenError = componentName
		? {
			name: 'No component import found',
			message: `No component file found for the "${ componentName }" component.`,
		}
		: {
			name: 'No component found',
			message: 'We could not detect the component from your story file. Specify meta.component.',
		};
	const message = csf._metaStatement
		? storyShapeError(error.message, csf._metaStatement, csf.editor).message
		: error.message;

	return {
		id,
		name: componentName ?? title.split('/').at(-1)!.replace(/\s+/g, ''),
		path: storyFilePath,
		jsDocTags: {},
		renderer: 'solid',
		error: {
			name: error.name,
			message: `${ message }\n\n${ storyFilePath }:\n${ storyFile }`,
		},
	};
}

function missingSubcomponentPayload(declaredName: string, storyFilePath: string): DocgenSubcomponent {
	return {
		name: declaredName,
		path: storyFilePath,
		jsDocTags: {},
		renderer: 'solid',
		error: {
			name: 'No component import found',
			message: `No component file found for the "${ declaredName }" subcomponent.`,
		},
	};
}

interface PreparedDocgenInput {
	id: string;
	title: string;
	importPath: string;
	storyPath: string;
	storyFile: string;
	csf: CsfFile;
	declaredSubcomponents: ReturnType<typeof extractDeclaredSubcomponents>;
	allComponents: Awaited<ReturnType<typeof getComponents>>;
	component: ReturnType<typeof findMatchingComponent>;
	referencedArgNames: ReturnType<typeof collectCsfArgNames>;
}

async function prepareDocgenInput(
	input: DocgenProviderInput,
	resolver: ModuleResolver
): Promise<PreparedDocgenInput | undefined> {
	const { importPath, title, id } = readEntry(input.entry);

	if (!importPath) {
		return undefined;
	}

	const storyPath = join(process.cwd(), importPath);
	const storyFile = readFileSync(storyPath, 'utf8');
	const csf = loadCsf(storyFile, { makeTitle: () => title, fileName: storyPath }).parse();
	const declaredSubcomponents = extractDeclaredSubcomponents(csf);
	const allComponents = await getComponents({
		csf,
		storyFilePath: storyPath,
		additionalComponentNames: declaredSubcomponents.map(subcomponent => subcomponent.componentName),
		resolver,
	});
	const component = findMatchingComponent(allComponents, csf._meta?.component, title);
	const referencedArgNames = collectCsfArgNames(csf);

	return {
		id,
		title,
		importPath,
		storyPath,
		storyFile,
		csf,
		declaredSubcomponents,
		allComponents,
		component,
		referencedArgNames,
	};
}

function collectComponentFiles(prepared: PreparedDocgenInput): string[] {
	const files: string[] = [];

	if (prepared.component?.path && prepared.component.importName) {
		files.push(prepared.component.path);
	}

	for (const declared of prepared.declaredSubcomponents) {
		const resolved = findExactComponentMatch(prepared.allComponents, declared.componentName);

		if (resolved?.path && resolved.importName) {
			files.push(resolved.path);
		}
	}

	return files;
}

function finishDocgen(
	manager: SolidComponentMetaManager,
	prepared: PreparedDocgenInput
): DocgenPayload {
	const {
		id,
		title,
		importPath,
		storyPath,
		storyFile,
		csf,
		declaredSubcomponents,
		allComponents,
		component,
		referencedArgNames,
	} = prepared;

	if (component?.path && component.importName) {
		const extracted = manager.extractFromComponentFile(
			component.path,
			component.member ?? component.importName,
			referencedArgNames
		);

		if (extracted) {
			component.reactComponentMeta = extracted;
		}
	}

	const doc = component?.reactComponentMeta;
	const metaJsDoc = extractDescription(csf._metaStatement, csf.editor) || undefined;
	// Like React, the component itself carries no `import`: story docs serve the file's import block.
	const ours = doc ? docPayload(doc, component, { metaJsDoc }) : undefined;

	if (!ours) {
		return missingComponentPayload({ id, title, storyFilePath: importPath, storyFile, csf });
	}

	const packageName = declaredSubcomponents.length > 0
		? getImportablePackageName(component?.path, storyPath)
		: undefined;
	const subcomponents = Object.fromEntries(
		declaredSubcomponents.flatMap((declared) => {
			const resolved = findExactComponentMatch(allComponents, declared.componentName);

			if (!resolved) {
				return [[declared.name, missingSubcomponentPayload(declared.name, importPath)]];
			}

			if (!resolved.path || !resolved.importName) {
				return [];
			}

			const extracted = manager.extractFromComponentFile(
				resolved.path,
				resolved.member ?? resolved.importName
			);

			if (extracted) {
				resolved.reactComponentMeta = extracted;
			}

			// Named by the declared key, like React: `{ Header: Card.Header }` documents `Header`.
			const payload = docPayload(resolved.reactComponentMeta, resolved, {
				name: declared.name,
				sourceImport: subcomponentImport(resolved, packageName),
			});

			return payload ? [[declared.name, {
				...payload,
				path: componentPathFromStory(importPath, storyPath, resolved.path),
			}]] : [];
		})
	);

	return {
		id,
		...ours,
		// Core's contract: the payload `path` is the story file, not the component file.
		path: importPath,
		...(Object.keys(subcomponents).length > 0 ? { subcomponents } : {}),
	};
}

export async function extractDocgen(
	manager: SolidComponentMetaManager,
	input: DocgenProviderInput,
	resolver = createDocsModuleResolver()
): Promise<DocgenPayload | undefined> {
	const prepared = await prepareDocgenInput(input, resolver);

	return prepared ? finishDocgen(manager, prepared) : undefined;
}

async function extractDocgenSafe(
	manager: SolidComponentMetaManager,
	input: DocgenProviderInput
): Promise<DocgenPayload | undefined> {
	try {
		return await extractDocgen(manager, input);
	}
	catch {
		return undefined;
	}
}

async function extractDocgenList(
	manager: SolidComponentMetaManager,
	inputs: readonly DocgenProviderInput[]
): Promise<PromiseSettledResult<DocgenPayload | undefined>[]> {
	if (inputs.length === 0) {
		return [];
	}

	const resolver = createDocsModuleResolver();
	const prepared = await Promise.all(
		inputs.map(async(input) => {
			try {
				return await prepareDocgenInput(input, resolver);
			}
			catch {
				return undefined;
			}
		})
	);
	const componentFiles = prepared.flatMap(item => (item ? collectComponentFiles(item) : []));

	if (componentFiles.length > 0) {
		manager.ensureComponentFiles(componentFiles);
	}

	return prepared.map((item): PromiseSettledResult<DocgenPayload | undefined> => {
		if (!item) {
			return { status: 'fulfilled', value: undefined };
		}

		try {
			return { status: 'fulfilled', value: finishDocgen(manager, item) };
		}
		catch {
			return { status: 'fulfilled', value: undefined };
		}
	});
}

/**
 * The manager the worker keeps for its whole life. It watches the directories of the files its
 * programs read, so an edit to a file the component only imports (a types file, a barrel between the
 * story and the component) reaches the next request. The mtime check of the requested component
 * file alone cannot see those. The watchers do not keep the process alive; `dispose()` closes them.
 */
export function createDocgenManager() {
	const manager = new SolidComponentMetaManager(ts);

	manager.startWatching();

	return manager;
}

// Overloaded across both <11.0.8 (single input) and >=11.0.8 (list of inputs) middleware contracts.
type DualDocgenExtract = ((
	manager: SolidComponentMetaManager,
	input: DocgenProviderInput
) => Promise<DocgenPayload | undefined>) & ((
	manager: SolidComponentMetaManager,
	inputs: readonly DocgenProviderInput[]
) => Promise<PromiseSettledResult<DocgenPayload | undefined>[]>);

export function createDocgenProvider(): DocgenMiddleware {
	const extract = ((
		manager: SolidComponentMetaManager,
		inputOrInputs: DocgenProviderInput | readonly DocgenProviderInput[]
	) => (
		isInputList(inputOrInputs)
			? extractDocgenList(manager, inputOrInputs)
			: extractDocgenSafe(manager, inputOrInputs)
	)) as DualDocgenExtract;

	return createLazyDocgenMiddleware<SolidComponentMetaManager>({
		createManager: async() => createDocgenManager(),
		extract,
	});
}
