/**
 * Minimal structural contract between Solid's component-meta extractors and the TypeScript
 * compiler API. Kept strictly within Storybook's `DocgenTypeScript` / `DocgenTypeChecker`
 * surface (and TS 7.1 native facades) so the extractors do not depend on `@typescript/typescript6`
 * directly.
 */

export interface SolidDocgenSymbolDisplayPart {
    text: string;
    kind: string;
}

export interface SolidDocgenJsDocTagInfo {
    name: string;
    text?: readonly SolidDocgenSymbolDisplayPart[] | undefined;
}

export interface SolidDocgenNode {
    readonly kind: number;
    getSourceFile(): SolidDocgenSourceFile;
    getText(sourceFile?: SolidDocgenSourceFile): string;
}

export interface SolidDocgenSourceFile extends SolidDocgenNode {
    readonly fileName: string;
}

export interface SolidDocgenIdentifier extends SolidDocgenNode {
    readonly text: string;
}

export interface SolidDocgenQualifiedName extends SolidDocgenNode {
    readonly right: SolidDocgenIdentifier;
}

export type SolidDocgenEntityName = SolidDocgenIdentifier | SolidDocgenQualifiedName;

export interface SolidDocgenStringLiteral extends SolidDocgenNode {
    readonly text: string;
}

export type SolidDocgenTypeNode = SolidDocgenNode;

export interface SolidDocgenTypeOperatorNode extends SolidDocgenTypeNode {
    readonly operator: number;
    readonly type: SolidDocgenTypeNode;
}

export interface SolidDocgenTypeQueryNode extends SolidDocgenTypeNode {
    readonly exprName?: SolidDocgenEntityName | undefined;
    readonly expr?: SolidDocgenEntityName | undefined;
}

export interface SolidDocgenLiteralTypeNode extends SolidDocgenTypeNode {
    readonly literal: SolidDocgenNode;
}

export interface SolidDocgenIndexedAccessTypeNode extends SolidDocgenTypeNode {
    readonly objectType: SolidDocgenTypeNode;
    readonly indexType: SolidDocgenTypeNode;
}

export interface SolidDocgenPropertySignature extends SolidDocgenNode {
    readonly type?: SolidDocgenTypeNode | undefined;
}

export interface SolidDocgenTypeAliasDeclaration extends SolidDocgenNode {
    readonly type: SolidDocgenTypeNode;
}

export interface SolidDocgenHeritageClause extends SolidDocgenNode {
    readonly token: number;
    readonly types: readonly SolidDocgenNode[];
}

export interface SolidDocgenInterfaceDeclaration extends SolidDocgenNode {
    readonly heritageClauses?: readonly SolidDocgenHeritageClause[] | undefined;
}

export interface SolidDocgenVariableDeclaration extends SolidDocgenNode {
    readonly initializer?: SolidDocgenNode | undefined;
}

export interface SolidDocgenAsExpression extends SolidDocgenNode {
    readonly expression: SolidDocgenNode;
}

export interface SolidDocgenArrayLiteralExpression extends SolidDocgenNode {
    readonly elements: readonly SolidDocgenNode[];
}

export interface SolidDocgenBindingElement extends SolidDocgenNode {
    readonly propertyName?: SolidDocgenNode | undefined;
    readonly name: SolidDocgenNode;
    readonly initializer?: SolidDocgenNode | undefined;
}

export interface SolidDocgenObjectBindingPattern extends SolidDocgenNode {
    readonly elements: readonly SolidDocgenBindingElement[];
}

export interface SolidDocgenParameterDeclaration extends SolidDocgenNode {
    readonly name: SolidDocgenNode;
}

export interface SolidDocgenFunctionLikeDeclaration extends SolidDocgenNode {
    readonly parameters: readonly SolidDocgenParameterDeclaration[];
}

export interface SolidDocgenSymbol {
    readonly flags: number;
    readonly valueDeclaration?: SolidDocgenNode | undefined;
    getName(): string;
    getDeclarations(): readonly SolidDocgenNode[] | undefined;
    getDocumentationComment(checker: SolidDocgenTypeChecker | undefined): readonly SolidDocgenSymbolDisplayPart[];
    getJsDocTags(checker?: SolidDocgenTypeChecker): readonly SolidDocgenJsDocTagInfo[];
}

export interface SolidDocgenSignature {
    readonly parameters: readonly SolidDocgenSymbol[];
    getReturnType(): SolidDocgenType;
}

export interface SolidDocgenType {
    readonly flags: number;
    readonly aliasSymbol?: SolidDocgenSymbol | undefined;
    /**
     * Present on TS 6 `ts.Type` and TS 7.1 `type.getAliasTypeArguments()`, though Storybook's
     * current `TypeFacade` omits it. Callers must guard with optional chaining.
     */
    readonly aliasTypeArguments?: readonly SolidDocgenType[] | undefined;
    getFlags(): number;
    getSymbol(): SolidDocgenSymbol | undefined;
    getProperties(): readonly SolidDocgenSymbol[];
    getApparentProperties(): readonly SolidDocgenSymbol[];
    getCallSignatures(): readonly SolidDocgenSignature[];
    getConstructSignatures(): readonly SolidDocgenSignature[];
    getConstraint(): SolidDocgenType | undefined;
    isUnion(): this is SolidDocgenUnionType;
    isIntersection(): this is SolidDocgenIntersectionType;
    isStringLiteral(): this is SolidDocgenStringLiteralType;
    isNumberLiteral(): this is SolidDocgenNumberLiteralType;
}

export interface SolidDocgenUnionType extends SolidDocgenType {
    readonly types: readonly SolidDocgenType[];
}

export interface SolidDocgenIntersectionType extends SolidDocgenType {
    readonly types: readonly SolidDocgenType[];
}

export interface SolidDocgenStringLiteralType extends SolidDocgenType {
    readonly value: string;
}

export interface SolidDocgenNumberLiteralType extends SolidDocgenType {
    readonly value: number;
}

export interface SolidDocgenTypeChecker {
    getAliasedSymbol(symbol: SolidDocgenSymbol): SolidDocgenSymbol;
    getExportsOfModule(moduleSymbol: SolidDocgenSymbol): readonly SolidDocgenSymbol[];
    getPropertyOfType(type: SolidDocgenType, propertyName: string): SolidDocgenSymbol | undefined;
    getSymbolAtLocation(node: SolidDocgenNode): SolidDocgenSymbol | undefined;
    getTypeAtLocation(node: SolidDocgenNode): SolidDocgenType;
    getTypeOfSymbol(symbol: SolidDocgenSymbol): SolidDocgenType;
    getTypeOfSymbolAtLocation(symbol: SolidDocgenSymbol, node: SolidDocgenNode): SolidDocgenType;
    getVoidType(): SolidDocgenType;
    typeToString(type: SolidDocgenType): string;
}

export interface SolidDocgenTypeScript {
    readonly SymbolFlags: {
        readonly Alias: number;
        readonly Optional: number;
    };
    readonly SyntaxKind: {
        readonly ExtendsKeyword: number;
        readonly KeyOfKeyword: number;
        /**
         * Present on the runtime `SyntaxKind` enum in both TS 6 and TS 7.1 `typescript-native`,
         * though Storybook's narrower `Pick` on `DocgenTypeScript['SyntaxKind']` omits it.
         */
        readonly TypeQuery: number;
    };
    readonly TypeFlags: {
        readonly Any: number;
        /**
         * `Boolean`, `Number`, and `String` are present on the runtime `TypeFlags` enum in both
         * TS 6 and TS 7.1 `typescript-native`, though Storybook's narrower `Pick` on
         * `DocgenTypeScript['TypeFlags']` omits them.
         */
        readonly Boolean: number;
        readonly BooleanLiteral: number;
        readonly Null: number;
        readonly Number: number;
        readonly Object: number;
        readonly String: number;
        readonly Undefined: number;
    };
    displayPartsToString(displayParts: readonly SolidDocgenSymbolDisplayPart[] | undefined): string;
    isArrayLiteralExpression(node: SolidDocgenNode): node is SolidDocgenArrayLiteralExpression;
    isArrowFunction(node: SolidDocgenNode): node is SolidDocgenFunctionLikeDeclaration;
    isAsExpression(node: SolidDocgenNode): node is SolidDocgenAsExpression;
    isBindingElement(node: SolidDocgenNode): node is SolidDocgenBindingElement;
    isFunctionDeclaration(node: SolidDocgenNode): node is SolidDocgenFunctionLikeDeclaration;
    isFunctionExpression(node: SolidDocgenNode): node is SolidDocgenFunctionLikeDeclaration;
    isIdentifier(node: SolidDocgenNode): node is SolidDocgenIdentifier;
    isIndexedAccessTypeNode(node: SolidDocgenNode): node is SolidDocgenIndexedAccessTypeNode;
    isInterfaceDeclaration(node: SolidDocgenNode): node is SolidDocgenInterfaceDeclaration;
    isLiteralTypeNode(node: SolidDocgenNode): node is SolidDocgenLiteralTypeNode;
    isObjectBindingPattern(node: SolidDocgenNode): node is SolidDocgenObjectBindingPattern;
    isPropertySignature(node: SolidDocgenNode): node is SolidDocgenPropertySignature;
    isQualifiedName(node: SolidDocgenNode): node is SolidDocgenQualifiedName;
    isStringLiteral(node: SolidDocgenNode): node is SolidDocgenStringLiteral;
    isTypeAliasDeclaration(node: SolidDocgenNode): node is SolidDocgenTypeAliasDeclaration;
    isTypeOperatorNode(node: SolidDocgenNode): node is SolidDocgenTypeOperatorNode;
    isVariableDeclaration(node: SolidDocgenNode): node is SolidDocgenVariableDeclaration;
}
