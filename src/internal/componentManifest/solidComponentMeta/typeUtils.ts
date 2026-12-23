import type { SerializedProp } from '../types';
import type {
    SolidDocgenSymbol,
    SolidDocgenType,
    SolidDocgenTypeChecker,
    SolidDocgenTypeScript,
} from './tsContract';

export const MAX_UNWRAP_DEPTH = 5;
export const MAX_SERIALIZATION_DEPTH = 5;
export const SOLID_COMPONENT_TYPE_ALIASES = /^(?:Component|VoidComponent|ParentComponent|FlowComponent)$/;

export function resolveAliasedSymbol(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    symbol: SolidDocgenSymbol
) {
    return symbol.flags & typescript.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
}

export function isNullishType(typescript: SolidDocgenTypeScript, type: SolidDocgenType) {
    const flags = type.getFlags();

    return !!(flags & typescript.TypeFlags.Undefined) || !!(flags & typescript.TypeFlags.Null);
}

export function isLiteralType(type: SolidDocgenType) {
    return type.isStringLiteral() || type.isNumberLiteral();
}

export function isBooleanLiteralType(typescript: SolidDocgenTypeScript, type: SolidDocgenType) {
    return !!(type.getFlags() & typescript.TypeFlags.BooleanLiteral);
}

export function isObjectLikeType(typescript: SolidDocgenTypeScript, type: SolidDocgenType) {
    return !!(type.flags & typescript.TypeFlags.Object)
        && !isLiteralType(type)
        && !isBooleanLiteralType(typescript, type);
}

export function filterDiscriminatedUnionMembers(
    typescript: SolidDocgenTypeScript,
    types: readonly SolidDocgenType[]
) {
    return types.filter(
        member => !isNullishType(typescript, member) && isObjectLikeType(typescript, member)
    );
}

export function getLiteralTypesFromPropType(typescript: SolidDocgenTypeScript, type: SolidDocgenType) {
    if (isLiteralType(type)) {
        return [type];
    }

    if (type.isUnion()) {
        return type.types.filter(
            member => !isNullishType(typescript, member) && isLiteralType(member)
        );
    }

    return [];
}

export function literalTypeToDocgenValue(type: SolidDocgenType) {
    if (type.isStringLiteral()) {
        return JSON.stringify(type.value);
    }

    if (type.isNumberLiteral()) {
        return JSON.stringify(type.value);
    }

    return JSON.stringify(type);
}

export function serializeEnumFromLiteralTypes(
    checker: SolidDocgenTypeChecker,
    literals: readonly SolidDocgenType[]
): SerializedProp['type'] {
    return {
        name: 'enum',
        raw: literals.map(literal => checker.typeToString(literal)).join(' | '),
        value: literals.map(literal => ({
            value: literalTypeToDocgenValue(literal),
        })),
    };
}
