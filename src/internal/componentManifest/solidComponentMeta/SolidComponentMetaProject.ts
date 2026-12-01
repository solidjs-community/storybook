import { createLanguage, FileMap, type SourceScript } from '@volar/language-core';
import { createLanguageServiceHost, resolveFileLanguageId } from '@volar/typescript';
import * as path from 'node:path';
import {
    type FileSnapshotCache,
    ProgramBackedProject,
    ProjectFileTracker,
} from 'storybook/internal/component-meta';

import { resolveFromComponentFile, serializeComponentDoc } from './resolveProps';

import type ts from '@typescript/typescript6';
import type { SolidComponentDoc } from '../types';

/**
 * One TypeScript LanguageService per tsconfig, shaped like React's `ComponentMetaProject`. Core's
 * `ProgramBackedProject` answers the manager's membership and lifecycle questions and its
 * `ProjectFileTracker` owns snapshot freshness; this class builds the Volar-backed service and
 * runs the Solid prop extraction.
 */
export class SolidComponentMetaProject extends ProgramBackedProject<ts.IScriptSnapshot, ts.SourceFile | undefined> {
    protected readonly service: ts.LanguageService;
    protected readonly files: ProjectFileTracker<ts.IScriptSnapshot>;

    constructor(
        private readonly typescript: typeof ts,
        private readonly commandLine: ts.ParsedCommandLine,
        readonly configFileName: string | undefined,
        fsFileSnapshots: FileSnapshotCache<ts.IScriptSnapshot>,
        getCommandLineFn?: () => ts.ParsedCommandLine
    ) {
        super();
        this.files = new ProjectFileTracker(
            typescript,
            commandLine,
            fsFileSnapshots,
            text => typescript.ScriptSnapshot.fromString(text),
            getCommandLineFn
        );

        const language = createLanguage(
            [{ getLanguageId: fileName => resolveFileLanguageId(fileName) }],
            new FileMap(typescript.sys.useCaseSensitiveFileNames) as Map<string, SourceScript<string>>,
            (fileName, includeFsFiles) => {
                if (!includeFsFiles) {
                    return;
                }

                const snapshot = this.files.getSnapshot(fileName);

                if (snapshot) {
                    language.scripts.set(fileName, snapshot);
                }
                else {
                    language.scripts.delete(fileName);
                }
            }
        );

        const projectHost = {
            getCurrentDirectory: () => (
                this.configFileName
                    ? path.dirname(this.configFileName)
                    : commandLine.options.rootDir ?? process.cwd()
            ),
            getCompilationSettings: () => this.commandLine.options,
            getProjectReferences: () => this.commandLine.projectReferences,
            getProjectVersion: () => this.files.getProjectVersion(),
            getScriptFileNames: () => this.files.getScriptFileNames(),
        };

        // Volar is typed against `typescript`; we always pass @typescript/typescript6 (same API shape).
        const { languageServiceHost } = createLanguageServiceHost(
            typescript as never,
            typescript.sys as never,
            language,
            s => s,
            projectHost as never
        );

        this.service = typescript.createLanguageService(
            Object.assign(languageServiceHost, {
                // Like tsserver and React's docgen, read a referenced project's sources instead of its
                // build output, which a project that was never built does not have. Internal flag.
                useSourceOfProjectReferenceRedirect: () => true,
            }) as never
        );
    }

    getCommandLine(): ts.ParsedCommandLine {
        return this.commandLine;
    }

    extractFromComponentFile(
        componentPath: string,
        exportName: string,
        referencedArgNames?: ReadonlySet<string>
    ): SolidComponentDoc | undefined {
        this.files.ensureFiles([componentPath]);
        this.files.ensureFresh([componentPath]);

        let found = this.resolveExport(componentPath, exportName);
        const declarationFile = found?.resolved.symbol.valueDeclaration?.getSourceFile();

        // A barrel's re-export is declared in another file, which the program only re-reads once it is fresh.
        if (declarationFile && declarationFile !== found?.sourceFile && this.files.ensureFresh([declarationFile.fileName])) {
            found = this.resolveExport(componentPath, exportName);
        }

        if (!found) {
            return undefined;
        }

        const { checker, resolved } = found;
        const sourceFile = resolved.symbol.valueDeclaration?.getSourceFile() ?? found.sourceFile;
        const resolvedComponent = sourceFile === found.sourceFile
            ? resolved
            : { ...resolved, componentRef: { ...resolved.componentRef, path: sourceFile.fileName } };

        return serializeComponentDoc(this.typescript, checker, {
            sourceFile,
            resolvedComponent,
            ...(referencedArgNames ? { referencedArgNames } : {}),
        });
    }

    /** The component `exportName` of the file names, followed through the aliases a barrel writes. */
    private resolveExport(componentPath: string, exportName: string) {
        const program = this.service.getProgram();
        const sourceFile = program?.getSourceFile(componentPath);

        if (!program || !sourceFile) {
            return undefined;
        }

        const checker = program.getTypeChecker();
        const resolved = resolveFromComponentFile(
            this.typescript,
            checker,
            sourceFile,
            exportName,
            { componentName: exportName, importName: exportName, path: componentPath }
        );

        return resolved && { checker, sourceFile, resolved };
    }
}
