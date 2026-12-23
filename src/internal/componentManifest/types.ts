import type { SolidDocgenSymbol, SolidDocgenType } from './solidComponentMeta/tsContract';

export interface SerializedPropIf {
    arg: string;
    eq: string | number | boolean;
}

export interface SerializedPropType {
    name: string;
    raw?: string;
    value?: Array<{ value: string }>;
}

export interface SerializedProp {
    name: string;
    description?: string;
    required: boolean;
    type: SerializedPropType;
    defaultValue?: { value: string };
    if?: SerializedPropIf;
}

export interface SolidComponentDoc {
    displayName?: string;
    exportName: string;
    filePath: string;
    description?: string;
    jsDocTags?: Record<string, string[]>;
    props: Record<string, SerializedProp>;
}

export interface ComponentRef {
    componentName: string;
    localImportName?: string;
    importId?: string;
    importName?: string;
    member?: string;
    namespace?: string;
    path?: string;
    jsxDepth?: number;
    isPackage?: boolean;
    reactComponentMeta?: SolidComponentDoc;
}

export interface ResolvedComponent {
    componentRef: ComponentRef;
    propsType: SolidDocgenType;
    symbol: SolidDocgenSymbol;
}
