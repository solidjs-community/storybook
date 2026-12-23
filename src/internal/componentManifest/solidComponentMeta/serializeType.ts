import {
    trySerializeDiscriminatedUnion,
    trySerializeDiscriminatedUnionEnumFromMembers,
} from './discriminatedUnion';
import {
    isBooleanLiteralType,
    isLiteralType,
    isNullishType,
    literalTypeToDocgenValue,
    MAX_SERIALIZATION_DEPTH,
    serializeEnumFromLiteralTypes,
} from './typeUtils';

import type { SerializedProp } from '../types';
import type {
    SolidDocgenIdentifier,
    SolidDocgenIndexedAccessTypeNode,
    SolidDocgenNode,
    SolidDocgenPropertySignature,
    SolidDocgenSymbol,
    SolidDocgenType,
    SolidDocgenTypeChecker,
    SolidDocgenTypeNode,
    SolidDocgenTypeQueryNode,
    SolidDocgenTypeScript,
    SolidDocgenUnionType,
} from './tsContract';

const ARRAY_SYMBOL_NAMES = new Set(['Array', 'ReadonlyArray']);

function parseStringLiteralToken(token: string) {
    if (
        (token.startsWith('"') && token.endsWith('"'))
        || (token.startsWith('\'') && token.endsWith('\''))
    ) {
        try {
            return JSON.parse(token.replace(/^'/, '"').replace(/'$/, '"')) as string;
        }
        catch {
            return token.slice(1, -1);
        }
    }

    return undefined;
}

function tryParseStringUnion(typeName: string): SerializedProp['type'] | undefined {
    if (!typeName.includes('|')) {
        return undefined;
    }

    const parts = typeName
        .split('|')
        .map(part => part.trim())
        .filter(part => part !== 'undefined' && part !== 'null');
    const stringLiterals = parts
        .map(parseStringLiteralToken)
        .filter((value): value is string => value != null);

    if (stringLiterals.length === 0 || stringLiterals.length !== parts.length) {
        return undefined;
    }

    return {
        name: 'enum',
        raw: typeName,
        value: stringLiterals.map(value => ({ value: JSON.stringify(value) })),
    };
}

function resolveKeyofTypeofConstArray(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    declaration: SolidDocgenPropertySignature
): SerializedProp['type'] | undefined {
    const typeNode = declaration.type;

    if (
        !typeNode
        || !typescript.isTypeOperatorNode(typeNode)
        || typeNode.operator !== typescript.SyntaxKind.KeyOfKeyword
    ) {
        return undefined;
    }

    const operand = typeNode.type;

    if (!operand || operand.kind !== typescript.SyntaxKind.TypeQuery) {
        return undefined;
    }

    const typeQuery = operand as SolidDocgenTypeQueryNode;
    const queryName = typeQuery.exprName ?? typeQuery.expr;

    let identifier: SolidDocgenIdentifier | undefined;

    if (queryName && typescript.isIdentifier(queryName)) {
        identifier = queryName;
    }
    else if (queryName && typescript.isQualifiedName(queryName)) {
        identifier = queryName.right;
    }

    if (!identifier || !typescript.isIdentifier(identifier)) {
        return undefined;
    }

    const constSymbol = checker.getSymbolAtLocation(identifier);

    if (
        !constSymbol?.valueDeclaration
        || !typescript.isVariableDeclaration(constSymbol.valueDeclaration)
    ) {
        return undefined;
    }

    const initializer = constSymbol.valueDeclaration.initializer;

    if (
        !initializer
        || !typescript.isAsExpression(initializer)
        || !typescript.isArrayLiteralExpression(initializer.expression)
    ) {
        return undefined;
    }

    const { elements } = initializer.expression;

    if (elements.length === 0) {
        return undefined;
    }

    if (elements.length === 1) {
        return { name: 'number', raw: '0' };
    }

    const indices = elements.map((_, index) => index);

    return {
        name: 'enum',
        raw: indices.join(' | '),
        value: indices.map(index => ({ value: String(index) })),
    };
}

function isEmptyStringLiteral(type: SolidDocgenType) {
    return type.isStringLiteral() && type.value === '';
}

function isFalseBooleanLiteral(
    checker: SolidDocgenTypeChecker,
    type: SolidDocgenType,
    typescript: SolidDocgenTypeScript
) {
    return isBooleanLiteralType(typescript, type) && checker.typeToString(type) === 'false';
}

function isTrueBooleanLiteral(
    checker: SolidDocgenTypeChecker,
    type: SolidDocgenType,
    typescript: SolidDocgenTypeScript
) {
    return isBooleanLiteralType(typescript, type) && checker.typeToString(type) === 'true';
}

function isBooleanishType(typescript: SolidDocgenTypeScript, type: SolidDocgenType) {
    return isBooleanLiteralType(typescript, type)
        || !!(type.getFlags() & typescript.TypeFlags.Boolean)
        || isEmptyStringLiteral(type);
}

const SOLID_JSX_ATTRIBUTE_HELPER_NAMES = new Set([
    'BooleanAttribute',
    'BooleanProperty',
    'EnumeratedAcceptsEmpty',
    'EnumeratedPseudoBoolean',
    'RemoveAttribute',
    'RemoveProperty',
]);

function isSolidJsxAttributeHelperName(name: string | undefined) {
    return name != null && SOLID_JSX_ATTRIBUTE_HELPER_NAMES.has(name);
}

function isSolidJsxAttributeUnion(checker: SolidDocgenTypeChecker, type: SolidDocgenUnionType) {
    if (SOLID_JSX_ATTRIBUTE_HELPER_NAMES.has(type.aliasSymbol?.getName() ?? '')) {
        return true;
    }

    if ([...SOLID_JSX_ATTRIBUTE_HELPER_NAMES].some(name => checker.typeToString(type).includes(name))) {
        return true;
    }

    return type.types.some(member => isSolidJsxAttributeHelperName(member.aliasSymbol?.getName()));
}

function isSolidJsxRemoveAttributeAlias(type: SolidDocgenType) {
    const name = type.aliasSymbol?.getName();

    return name === 'RemoveAttribute' || name === 'RemoveProperty';
}

// Solid JSX uses `RemoveAttribute` (`undefined | false`) to omit an attr, not as a value.
function stripSolidJsxAttributeSentinels(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    members: readonly SolidDocgenType[]
) {
    let remaining = members.filter(member =>
        !isNullishType(typescript, member) && !isSolidJsxRemoveAttributeAlias(member)
    );

    const hasConcrete = remaining.some(member =>
        !isBooleanLiteralType(typescript, member) && !isEmptyStringLiteral(member)
    );

    if (hasConcrete) {
        remaining = remaining.filter(member => !isFalseBooleanLiteral(checker, member, typescript));
    }

    const hasNamedLiterals = remaining.some(member =>
        (member.isStringLiteral() && member.value !== '')
        || member.isNumberLiteral()
    );

    if (hasNamedLiterals) {
        remaining = remaining.filter(member =>
            !isTrueBooleanLiteral(checker, member, typescript) && !isEmptyStringLiteral(member)
        );
    }

    return remaining;
}

function isStringAndNumberUnion(typescript: SolidDocgenTypeScript, members: readonly SolidDocgenType[]) {
    if (members.length !== 2) {
        return false;
    }

    const flags = members.map(member => member.getFlags());

    return flags.some(flag => flag & typescript.TypeFlags.String)
        && flags.some(flag => flag & typescript.TypeFlags.Number);
}

function unwrapUtilityTypeAlias(type: SolidDocgenType): SolidDocgenType | undefined {
    const aliasName = type.aliasSymbol?.getName();

    if (
        (aliasName === 'Readonly' || aliasName === 'Partial')
        && type.aliasTypeArguments?.length === 1
    ) {
        return type.aliasTypeArguments[0];
    }

    return undefined;
}

function isAutocompleteStringUnion(typescript: SolidDocgenTypeScript, rawMembers: readonly SolidDocgenType[]) {
    const members = rawMembers.filter(member => !isNullishType(typescript, member));
    const stringLiterals = members.filter(member => member.isStringLiteral());

    if (stringLiterals.length === 0) {
        return false;
    }

    const hasStringWidening = members.some((member) => {
        if (member.getFlags() & typescript.TypeFlags.String) {
            return true;
        }

        if (!member.isIntersection()) {
            return false;
        }

        return member.types.some(
            intersectionMember => !!(intersectionMember.getFlags() & typescript.TypeFlags.String)
        );
    });

    if (!hasStringWidening) {
        return false;
    }

    return members.every((member) => {
        if (member.isStringLiteral()) {
            return true;
        }

        if (member.getFlags() & typescript.TypeFlags.String) {
            return true;
        }

        if (!member.isIntersection()) {
            return false;
        }

        const intersectionMembers = member.types;

        return intersectionMembers.some(
            intersectionMember => !!(intersectionMember.getFlags() & typescript.TypeFlags.String)
        ) && intersectionMembers.some(
            intersectionMember => !!(intersectionMember.getFlags() & typescript.TypeFlags.Object)
        );
    });
}

function serializeObjectFromApparentProperties(
    checker: SolidDocgenTypeChecker,
    type: SolidDocgenType
): SerializedProp['type'] {
    const entries = type.getApparentProperties()
        .map(prop => `${ prop.getName() }: ${ checker.typeToString(checker.getTypeOfSymbol(prop)) }`)
        .sort();

    const name = `{ ${ entries.join('; ') }; }`;

    return { name, raw: name };
}

const EXPANDABLE_UTILITY_ALIASES = new Set(['Pick', 'Omit', 'Required']);

function shouldSerializeFromApparentProperties(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    type: SolidDocgenType
) {
    const properties = type.getApparentProperties();

    if (properties.length === 0) {
        return false;
    }

    if (type.getCallSignatures().length > 0 || type.getConstructSignatures().length > 0) {
        return false;
    }

    const utilityName = type.aliasSymbol?.getName();

    if (utilityName && EXPANDABLE_UTILITY_ALIASES.has(utilityName)) {
        return true;
    }

    if (!(type.flags & typescript.TypeFlags.Object) || type.isUnion()) {
        return false;
    }

    if (!type.aliasSymbol) {
        return false;
    }

    const printed = checker.typeToString(type);

    return printed === type.aliasSymbol.getName();
}

function isObjectTypeLiteral(typescript: SolidDocgenTypeScript, type: SolidDocgenType) {
    if (!(type.flags & typescript.TypeFlags.Object)) {
        return false;
    }

    if (type.getCallSignatures().length > 0 || type.getConstructSignatures().length > 0) {
        return false;
    }

    return type.getProperties().length > 0;
}

function isMergeableObjectIntersection(typescript: SolidDocgenTypeScript, type: SolidDocgenType) {
    if (!type.isIntersection()) {
        return false;
    }

    const members = type.types.filter(member => !isNullishType(typescript, member));

    if (members.length < 2) {
        return false;
    }

    return members.every(member => isObjectTypeLiteral(typescript, member));
}

function getStringLiteralIndexKey(typescript: SolidDocgenTypeScript, indexType: SolidDocgenTypeNode) {
    if (typescript.isLiteralTypeNode(indexType) && typescript.isStringLiteral(indexType.literal)) {
        return indexType.literal.text;
    }

    return undefined;
}

function isSimpleResolvedType(typescript: SolidDocgenTypeScript, type: SolidDocgenType) {
    if (type.isStringLiteral() || type.isNumberLiteral() || isBooleanLiteralType(typescript, type)) {
        return true;
    }

    if (type.isUnion()) {
        const nonNullishTypes = type.types.filter(member => !isNullishType(typescript, member));

        if (nonNullishTypes.length === 0) {
            return false;
        }

        if (nonNullishTypes.every(isLiteralType) || nonNullishTypes.every(member => isBooleanLiteralType(typescript, member))) {
            return true;
        }

        return nonNullishTypes.every((member) => {
            const flags = member.getFlags();

            return !!(
                flags & typescript.TypeFlags.String
                || flags & typescript.TypeFlags.Number
                || flags & typescript.TypeFlags.Boolean
            );
        });
    }

    const flags = type.getFlags();

    return !!(
        flags & typescript.TypeFlags.String
        || flags & typescript.TypeFlags.Number
        || flags & typescript.TypeFlags.Boolean
    );
}

function resolveIndexedAccessPropertyType(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    node: SolidDocgenIndexedAccessTypeNode,
    contextNode: SolidDocgenNode
) {
    const indexKey = getStringLiteralIndexKey(typescript, node.indexType);

    if (!indexKey) {
        return undefined;
    }

    const objectType = checker.getTypeAtLocation(node.objectType);
    const property = checker.getPropertyOfType(objectType, indexKey);

    if (!property) {
        return undefined;
    }

    const declaration = property.valueDeclaration ?? property.getDeclarations()?.[0];
    const context = declaration ?? contextNode;

    return checker.getTypeOfSymbolAtLocation(property, context);
}

export interface ResolvedPropDeclarationType {
    type: SolidDocgenType;
    serializedType?: SerializedProp['type'];
}

export function resolvePropDeclarationType(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    prop: SolidDocgenSymbol,
    contextNode: SolidDocgenNode
): ResolvedPropDeclarationType {
    const propType = checker.getTypeOfSymbolAtLocation(prop, contextNode);
    const declaration = prop.valueDeclaration;

    if (declaration && typescript.isPropertySignature(declaration)) {
        const keyofTuple = resolveKeyofTypeofConstArray(typescript, checker, declaration);

        if (keyofTuple) {
            return { type: propType, serializedType: keyofTuple };
        }
    }

    if (!declaration || !typescript.isPropertySignature(declaration) || !declaration.type) {
        return { type: propType };
    }

    if (!typescript.isIndexedAccessTypeNode(declaration.type)) {
        return { type: propType };
    }

    const nodeType = checker.getTypeAtLocation(declaration.type);

    if (isSimpleResolvedType(typescript, nodeType)) {
        return { type: nodeType };
    }

    const resolved = resolveIndexedAccessPropertyType(
        typescript,
        checker,
        declaration.type,
        contextNode
    );

    if (!resolved || !isSimpleResolvedType(typescript, resolved)) {
        return { type: propType };
    }

    const currentName = checker.typeToString(propType);
    const resolvedName = checker.typeToString(resolved);

    if (currentName !== resolvedName) {
        return { type: resolved };
    }

    return { type: propType };
}

function serializeResolvedUnionMembers(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    rawMembers: readonly SolidDocgenType[],
    raw: string,
    isJsxAttributeUnion: boolean,
    isRequired: boolean,
    propName: string | undefined,
    depth: number
): SerializedProp['type'] | undefined {
    if (isAutocompleteStringUnion(typescript, rawMembers)) {
        return { name: 'string', raw };
    }

    const members = isJsxAttributeUnion
        ? stripSolidJsxAttributeSentinels(typescript, checker, rawMembers)
        : rawMembers.filter(member => !isNullishType(typescript, member));

    if (members.length === 0) {
        return { name: 'boolean', raw };
    }

    if (members.every(member => isBooleanishType(typescript, member))) {
        return { name: 'boolean', raw };
    }

    if (members.length === 1) {
        const soleType = members[0];

        if (soleType) {
            return serializeType(typescript, checker, soleType, isRequired, propName, depth + 1);
        }
    }

    const literalMembers = members.filter(isLiteralType);

    if (literalMembers.length > 0 && literalMembers.length === members.length) {
        return serializeEnumFromLiteralTypes(checker, literalMembers);
    }

    if (isStringAndNumberUnion(typescript, members)) {
        return { name: 'string', raw };
    }

    if (members.length >= 2) {
        const discriminated = trySerializeDiscriminatedUnionEnumFromMembers(
            typescript,
            checker,
            members,
            propName
        );

        if (discriminated) {
            return discriminated;
        }
    }

    return undefined;
}

export function serializeUnionMemberTypes(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    branchTypes: readonly SolidDocgenType[],
    isRequired: boolean,
    propName?: string,
    depth = 0
): SerializedProp['type'] {
    const uniqueBranches: SolidDocgenType[] = [];
    const seenBranches = new Set<string>();

    for (const branchType of branchTypes) {
        const key = checker.typeToString(branchType);

        if (!seenBranches.has(key)) {
            seenBranches.add(key);
            uniqueBranches.push(branchType);
        }
    }

    if (uniqueBranches.length === 1 && uniqueBranches[0]) {
        return serializeType(typescript, checker, uniqueBranches[0], isRequired, propName, depth);
    }

    const isJsxAttributeUnion = uniqueBranches.some(
        branch => isSolidJsxAttributeHelperName(branch.aliasSymbol?.getName())
            || (branch.isUnion() && isSolidJsxAttributeUnion(checker, branch))
    );

    const flatMembers: SolidDocgenType[] = [];
    const seenMembers = new Set<string>();

    const collect = (member: SolidDocgenType) => {
        if (
            member.isUnion()
            && !(member.getFlags() & typescript.TypeFlags.Boolean)
            && !isSolidJsxRemoveAttributeAlias(member)
        ) {
            for (const nested of member.types) {
                collect(nested);
            }

            return;
        }

        const key = checker.typeToString(member);

        if (!seenMembers.has(key)) {
            seenMembers.add(key);
            flatMembers.push(member);
        }
    };

    for (const branch of uniqueBranches) {
        collect(branch);
    }

    const raw = flatMembers.map(member => checker.typeToString(member)).join(' | ');
    const specialized = serializeResolvedUnionMembers(
        typescript,
        checker,
        flatMembers,
        raw,
        isJsxAttributeUnion,
        isRequired,
        propName,
        depth
    );

    if (specialized) {
        return specialized;
    }

    const parsedUnion = tryParseStringUnion(raw);

    if (parsedUnion) {
        return parsedUnion;
    }

    return { name: raw, raw };
}

export function serializeType(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    type: SolidDocgenType,
    isRequired: boolean,
    propName?: string,
    depth = 0
): SerializedProp['type'] {
    if (depth > MAX_SERIALIZATION_DEPTH) {
        return { name: checker.typeToString(type) };
    }

    const readonlyInner = unwrapUtilityTypeAlias(type);

    if (readonlyInner) {
        return serializeType(typescript, checker, readonlyInner, isRequired, propName, depth + 1);
    }

    if (type.isIntersection() && isMergeableObjectIntersection(typescript, type)) {
        return serializeObjectFromApparentProperties(checker, type);
    }

    if (shouldSerializeFromApparentProperties(typescript, checker, type)) {
        return serializeObjectFromApparentProperties(checker, type);
    }

    if (type.isUnion()) {
        const serializedUnion = serializeResolvedUnionMembers(
            typescript,
            checker,
            type.types,
            checker.typeToString(type),
            isSolidJsxAttributeUnion(checker, type),
            isRequired,
            propName,
            depth
        );

        if (serializedUnion) {
            return serializedUnion;
        }
    }

    if (!type.isUnion()) {
        const discriminatedUnion = trySerializeDiscriminatedUnion(
            typescript,
            checker,
            type,
            propName,
            depth
        );

        if (discriminatedUnion) {
            return discriminatedUnion;
        }
    }

    if (ARRAY_SYMBOL_NAMES.has(type.getSymbol()?.getName() ?? '')) {
        return { name: 'array', raw: checker.typeToString(type) };
    }

    if (type.isStringLiteral()) {
        return {
            name: 'enum',
            raw: checker.typeToString(type),
            value: [{ value: literalTypeToDocgenValue(type) }],
        };
    }

    if (type.isNumberLiteral()) {
        return { name: 'number', raw: checker.typeToString(type) };
    }

    const primitiveFlags = type.getFlags();

    if (primitiveFlags & typescript.TypeFlags.String) {
        return { name: 'string', raw: checker.typeToString(type) };
    }

    if (primitiveFlags & typescript.TypeFlags.Number) {
        return { name: 'number', raw: checker.typeToString(type) };
    }

    if (primitiveFlags & typescript.TypeFlags.Boolean) {
        return { name: 'boolean', raw: checker.typeToString(type) };
    }

    const constraint = type.getConstraint();

    if (constraint && constraint !== type) {
        return serializeType(typescript, checker, constraint, isRequired, propName, depth + 1);
    }

    const typeName = checker.typeToString(type);
    const parsedUnion = tryParseStringUnion(typeName);

    if (parsedUnion) {
        return parsedUnion;
    }

    return { name: typeName, raw: typeName };
}
