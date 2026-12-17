import ts from '@typescript/typescript6';
import * as path from 'node:path';
import {
    ComponentMetaManager,
    type ComponentMetaProjectFactory,
    type FileSnapshotCache,
} from 'storybook/internal/component-meta';

import { findTsConfigForFile, parseTsConfig } from './findTsConfigForFile';
import { SolidComponentMetaProject } from './SolidComponentMetaProject';

import type { SolidComponentDoc } from '../types';

const DEFAULT_INFERRED_OPTIONS: ts.CompilerOptions = {
    strict: true,
    esModuleInterop: true,
    allowJs: true,
    skipLibCheck: true,
    jsx: ts.JsxEmit.Preserve,
};

/**
 * Builds Solid projects for core's manager. Every project shares one mtime-cached snapshot map,
 * which is dropped on heap-pressure recycle and on dispose.
 */
function createSolidProjectFactory(
    typescript: typeof ts
): ComponentMetaProjectFactory<SolidComponentMetaProject, ts.ParsedCommandLine> {
    const fsFileSnapshots: FileSnapshotCache<ts.IScriptSnapshot> = new Map();

    return {
        parseCommandLine: (tsconfig) => {
            const commandLine = parseTsConfig(typescript, tsconfig);

            if (!commandLine) {
                throw new Error(`Cannot read ${ tsconfig }`);
            }

            return commandLine;
        },
        createConfiguredProject: (commandLine, tsconfig, getCommandLine) => new SolidComponentMetaProject(
            typescript,
            commandLine,
            tsconfig,
            fsFileSnapshots,
            getCommandLine
        ),
        createInferredProject: () => new SolidComponentMetaProject(
            typescript,
            { options: { ...DEFAULT_INFERRED_OPTIONS }, fileNames: [], errors: [] },
            undefined,
            fsFileSnapshots
        ),
        recycle: () => fsFileSnapshots.clear(),
        dispose: () => fsFileSnapshots.clear(),
    };
}

/**
 * The base's project cache, which Solid's tsconfig lookup fills instead of the base's own lookup.
 * Core keeps it private and has no hook for tsconfig selection. Optional so that, if core renames
 * it, docgen degrades to core's lookup instead of crashing; a spec pins that it still exists.
 */
interface ConfiguredProjectCache {
    getOrCreateConfiguredProject?(tsconfig: string): SolidComponentMetaProject | null;
}

/**
 * Solid specialization of core's `ComponentMetaManager`, which owns the project cache, file
 * watching and heap-pressure recycling. Only the tsconfig lookup stays ours: the closest tsconfig
 * that includes the file, directly or through project references, else the closest one. Core's
 * lookup falls back to an inferred project instead, which drops the user's `paths` and JSX options.
 */
export class SolidComponentMetaManager extends ComponentMetaManager<SolidComponentMetaProject, ts.ParsedCommandLine> {
    private readonly ts: typeof ts;

    /**
     * @param recycleHeapPressureRatio Fraction of the V8 heap limit at which programs are recycled.
     *   Pass `Infinity` in tests to disable; pass `0` to recycle after every extract.
     */
    constructor(typescript: typeof ts, recycleHeapPressureRatio?: number) {
        super(typescript, createSolidProjectFactory(typescript), recycleHeapPressureRatio);
        this.ts = typescript;
    }

    override getProjectForFile(fileName: string): SolidComponentMetaProject {
        const tsconfig = findTsConfigForFile(this.ts, fileName);
        const project = tsconfig
            ? (this as unknown as ConfiguredProjectCache).getOrCreateConfiguredProject?.(tsconfig)
            : undefined;

        return project ?? super.getProjectForFile(fileName);
    }

    /**
     * Gives every project the files a batch will extract from it, using Solid's tsconfig lookup so
     * each project builds its program once for the batch instead of once per component.
     */
    ensureComponentFiles(fileNames: readonly string[]): void {
        const resolvedPaths = new Set(fileNames.map(fileName => path.resolve(fileName)));
        const filesByProject = new Map<SolidComponentMetaProject, string[]>();

        for (const resolvedPath of resolvedPaths) {
            const project = this.getProjectForFile(resolvedPath);
            const bucket = filesByProject.get(project);

            if (bucket) {
                bucket.push(resolvedPath);
            }
            else {
                filesByProject.set(project, [resolvedPath]);
            }
        }

        for (const [project, filesOfProject] of filesByProject) {
            try {
                project.ensureFiles(filesOfProject);
            }
            catch {
                // A file that fails to join here still joins at its own extraction.
            }
        }
    }

    extractFromComponentFile(
        componentPath: string,
        exportName: string,
        referencedArgNames?: ReadonlySet<string>
    ): SolidComponentDoc | undefined {
        const doc = this.getProjectForFile(componentPath).extractFromComponentFile(
            path.resolve(componentPath),
            exportName,
            referencedArgNames
        );

        this.recycleProjectsIfHeapPressured();

        return doc;
    }
}

let sharedManager: SolidComponentMetaManager | undefined;

/**
 * Process-wide manager for `internal_getArgTypesData` (addon-vitest ghost stories), like React's
 * `getSharedComponentMetaManager`: building a TypeScript program is expensive, so keep one warm
 * instead of rebuilding it per call. The docgen server keeps its own manager in its worker.
 */
export function getSharedSolidComponentMetaManager(): SolidComponentMetaManager {
    // Always use the JS Compiler API from @typescript/typescript6, independent of the
    // consumer's `typescript` peer (which may be TypeScript 7 without a programmatic API).
    sharedManager ??= new SolidComponentMetaManager(ts);

    return sharedManager;
}

/** Engine id reported in `meta.docgen` of the components manifest. */
export const DOCGEN_ENGINE = 'solid-component-meta' as const;
