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
 * `ProjectFileTracker` owns snapshot freshness; this class builds the TypeScript language service
 * and runs the Solid prop extraction.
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

        const { sys } = typescript;
        // Solid components are plain TS/JS/JSX/TSX files and need no virtual-code plugins, so we
        // wire a LanguageServiceHost directly to ProjectFileTracker and typescript.sys.
        const host: ts.LanguageServiceHost & { useSourceOfProjectReferenceRedirect: () => boolean } = {
            getCompilationSettings: () => this.commandLine.options,
            getProjectReferences: () => this.commandLine.projectReferences,
            // TypeScript only re-reads script names, versions, and snapshots when this string moves.
            getProjectVersion: () => this.files.getProjectVersion(),
            getScriptFileNames: () => this.files.getScriptFileNames(),
            getScriptVersion: fileName => this.files.getScriptVersion(fileName),
            getScriptSnapshot: fileName => this.files.getSnapshot(fileName),
            getCurrentDirectory: () => (
                this.configFileName
                    ? path.dirname(this.configFileName)
                    : commandLine.options.rootDir ?? process.cwd()
            ),
            getDefaultLibFileName: options => typescript.getDefaultLibFilePath(options),
            useCaseSensitiveFileNames: () => sys.useCaseSensitiveFileNames,
            getNewLine: () => sys.newLine,
            fileExists: fileName => sys.fileExists(fileName),
            readFile: (fileName, encoding) => sys.readFile(fileName, encoding),
            ...(sys.realpath ? { realpath: sys.realpath.bind(sys) } : {}),
            directoryExists: directoryName => sys.directoryExists(directoryName),
            getDirectories: directoryName => sys.getDirectories(directoryName),
            readDirectory: (dirName, extensions, exclude, include, depth) => (
                sys.readDirectory(dirName, extensions, exclude, include, depth)
            ),
            // Like tsserver and React's docgen, read a referenced project's sources instead of its
            // build output, which a project that was never built does not have. Internal flag.
            useSourceOfProjectReferenceRedirect: () => true,
        };

        this.service = typescript.createLanguageService(host);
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
