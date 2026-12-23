import {
    filterDiscriminatedUnionMembers,
    getLiteralTypesFromPropType,
    MAX_SERIALIZATION_DEPTH,
    serializeEnumFromLiteralTypes,
} from './typeUtils';

import type { SerializedProp, SerializedPropIf } from '../types';
import type {
    SolidDocgenSymbol,
    SolidDocgenType,
    SolidDocgenTypeChecker,
    SolidDocgenTypeScript,
} from './tsContract';

function pickDiscriminantKey(discriminants: string[], propName?: string) {
    if (discriminants.length === 1) {
        return discriminants[0];
    }

    if (propName && discriminants.includes(propName)) {
        return propName;
    }

    return undefined;
}

export function getDiscriminantKeys(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    members: SolidDocgenType[]
) {
    const firstMember = members[0];

    if (!firstMember) {
        return [];
    }

    return firstMember.getProperties()
        .map(prop => prop.getName())
        .filter(key => members.every((member) => {
            const prop = checker.getPropertyOfType(member, key);

            if (!prop) {
                return false;
            }

            const propType = checker.getTypeOfSymbol(prop);

            return getLiteralTypesFromPropType(typescript, propType).length > 0;
        }));
}

function resolveUnionObjectMembers(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    type: SolidDocgenType,
    depth: number
): SolidDocgenType[] | undefined {
    if (depth > MAX_SERIALIZATION_DEPTH) {
        return undefined;
    }

    if (type.isUnion()) {
        const members = filterDiscriminatedUnionMembers(typescript, type.types);

        if (members.length >= 2) {
            return members;
        }

        return undefined;
    }

    if (type.aliasSymbol) {
        const aliasDeclaration = type.aliasSymbol.getDeclarations()?.[0];

        if (aliasDeclaration && typescript.isTypeAliasDeclaration(aliasDeclaration)) {
            return resolveUnionObjectMembers(
                typescript,
                checker,
                checker.getTypeAtLocation(aliasDeclaration.type),
                depth + 1
            );
        }
    }

    return undefined;
}

function serializeDiscriminatedUnionEnum(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    members: SolidDocgenType[],
    discriminantKey: string
): SerializedProp['type'] | undefined {
    const isSingleFieldTaggedUnion = members.every((member) => {
        const properties = member.getProperties();

        return properties.length === 1 && properties[0]?.getName() === discriminantKey;
    });

    if (!isSingleFieldTaggedUnion) {
        return undefined;
    }

    const literals: SolidDocgenType[] = [];
    const seen = new Set<string>();

    for (const member of members) {
        const prop = checker.getPropertyOfType(member, discriminantKey);

        if (!prop) {
            return undefined;
        }

        const memberLiterals = getLiteralTypesFromPropType(
            typescript,
            checker.getTypeOfSymbol(prop)
        );

        if (memberLiterals.length !== 1) {
            return undefined;
        }

        const literal = memberLiterals[0];

        if (!literal) {
            return undefined;
        }

        const literalKey = checker.typeToString(literal);

        if (seen.has(literalKey)) {
            continue;
        }

        seen.add(literalKey);
        literals.push(literal);
    }

    if (literals.length < 2) {
        return undefined;
    }

    return serializeEnumFromLiteralTypes(checker, literals);
}

export function trySerializeDiscriminatedUnionEnumFromMembers(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    members: SolidDocgenType[],
    propName?: string
): SerializedProp['type'] | undefined {
    const discriminantKey = pickDiscriminantKey(
        getDiscriminantKeys(typescript, checker, members),
        propName
    );

    if (!discriminantKey) {
        return undefined;
    }

    return serializeDiscriminatedUnionEnum(typescript, checker, members, discriminantKey);
}

export function trySerializeDiscriminatedUnion(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    type: SolidDocgenType,
    propName: string | undefined,
    depth: number
): SerializedProp['type'] | undefined {
    const members = resolveUnionObjectMembers(typescript, checker, type, depth);

    if (!members) {
        return undefined;
    }

    return trySerializeDiscriminatedUnionEnumFromMembers(typescript, checker, members, propName);
}

function literalTypeToConditionalEq(checker: SolidDocgenTypeChecker, type: SolidDocgenType) {
    if (type.isStringLiteral()) {
        return type.value;
    }

    if (type.isNumberLiteral()) {
        return type.value;
    }

    if (checker.typeToString(type) === 'true') {
        return true;
    }

    if (checker.typeToString(type) === 'false') {
        return false;
    }

    return undefined;
}

export function collectDiscriminatedUnionIfConditions(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    propsType: SolidDocgenType
): Map<string, SerializedPropIf> {
    if (!propsType.isUnion()) {
        return new Map();
    }

    const members = filterDiscriminatedUnionMembers(typescript, propsType.types);

    if (members.length < 2) {
        return new Map();
    }

    const discriminants = getDiscriminantKeys(typescript, checker, members);

    if (discriminants.length !== 1) {
        return new Map();
    }

    const discriminantKey = discriminants[0]!;

    if (!discriminantKey) {
        return new Map();
    }

    const propNames = new Set<string>();

    for (const member of members) {
        for (const memberProp of member.getProperties()) {
            propNames.add(memberProp.getName());
        }
    }

    const conditions = new Map<string, SerializedPropIf>();

    for (const propName of propNames) {
        if (propName === discriminantKey) {
            continue;
        }

        const branchesWithProp = members.filter(member => checker.getPropertyOfType(member, propName));

        if (branchesWithProp.length !== 1) {
            continue;
        }

        const branch = branchesWithProp[0]!;

        const discriminantProp = checker.getPropertyOfType(branch, discriminantKey);

        if (!discriminantProp) {
            continue;
        }

        const discriminantLiterals = getLiteralTypesFromPropType(
            typescript,
            checker.getTypeOfSymbol(discriminantProp)
        );

        if (discriminantLiterals.length !== 1) {
            continue;
        }

        const eq = literalTypeToConditionalEq(checker, discriminantLiterals[0]!);

        if (eq === undefined) {
            continue;
        }

        conditions.set(propName, { arg: discriminantKey, eq });
    }

    return conditions;
}

export function collectComponentProperties(
    typescript: SolidDocgenTypeScript,
    propsType: SolidDocgenType
): readonly SolidDocgenSymbol[] {
    if (!propsType.isUnion()) {
        return propsType.getApparentProperties();
    }

    const members = filterDiscriminatedUnionMembers(typescript, propsType.types);

    if (members.length < 2) {
        return propsType.getApparentProperties();
    }

    const propsByName = new Map<string, SolidDocgenSymbol>();

    for (const member of members) {
        for (const prop of member.getProperties()) {
            if (!propsByName.has(prop.getName())) {
                propsByName.set(prop.getName(), prop);
            }
        }
    }

    return [...propsByName.values()];
}

export function resolveUnionPropType(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    propsType: SolidDocgenType,
    propName: string
): readonly SolidDocgenType[] | undefined {
    if (!propsType.isUnion()) {
        return undefined;
    }

    const members = filterDiscriminatedUnionMembers(typescript, propsType.types);

    if (members.length < 2) {
        return undefined;
    }

    const propTypes = members.flatMap((member) => {
        const prop = checker.getPropertyOfType(member, propName);

        return prop ? [checker.getTypeOfSymbol(prop)] : [];
    });

    if (propTypes.length === 0) {
        return undefined;
    }

    return propTypes;
}

export function isPropOptionalInUnion(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    propsType: SolidDocgenType,
    propName: string
): boolean | undefined {
    if (!propsType.isUnion()) {
        return undefined;
    }

    const members = filterDiscriminatedUnionMembers(typescript, propsType.types);

    if (members.length < 2) {
        return undefined;
    }

    return members.some((member) => {
        const branchProp = checker.getPropertyOfType(member, propName);

        if (!branchProp) {
            return true;
        }

        return !!(branchProp.flags & typescript.SymbolFlags.Optional);
    });
}
