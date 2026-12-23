import {
    collectComponentProperties,
    collectDiscriminatedUnionIfConditions,
    isPropOptionalInUnion,
    resolveUnionPropType,
} from './discriminatedUnion';
import {
    getBulkSourceExclusions,
    propsTypeHasInterfaceHeritage,
    shouldIncludeComponentProp,
} from './domProps';
import {
    resolvePropDeclarationType,
    serializeType,
    serializeUnionMemberTypes,
} from './serializeType';
import { resolveAliasedSymbol } from './typeUtils';

import type { ResolvedComponent, SerializedProp, SolidComponentDoc } from '../types';
import type {
    SolidDocgenNode,
    SolidDocgenSourceFile,
    SolidDocgenSymbol,
    SolidDocgenTypeChecker,
    SolidDocgenTypeScript,
} from './tsContract';

function extractDefaultValueFromJsDoc(
    checker: SolidDocgenTypeChecker,
    prop: SolidDocgenSymbol
): { value: string } | undefined {
    const defaultTag = prop.getJsDocTags(checker).find(tag => tag.name === 'default');
    const value = defaultTag?.text?.map(part => part.text).join('').trim();

    if (!value) {
        return undefined;
    }

    return { value };
}

function extractDestructuringDefaultValue(
    typescript: SolidDocgenTypeScript,
    componentNode: SolidDocgenNode,
    propName: string,
    sourceFile: SolidDocgenSourceFile
): string | undefined {
    const fn = (
        typescript.isFunctionDeclaration(componentNode)
        || typescript.isFunctionExpression(componentNode)
        || typescript.isArrowFunction(componentNode)
    )
        ? componentNode
        : undefined;

    const param = fn?.parameters[0];

    if (!param || !typescript.isObjectBindingPattern(param.name)) {
        return undefined;
    }

    for (const element of param.name.elements) {
        if (!typescript.isBindingElement(element)) {
            continue;
        }

        let bindingPropName: string | undefined;

        if (element.propertyName && typescript.isIdentifier(element.propertyName)) {
            bindingPropName = element.propertyName.text;
        }
        else if (typescript.isIdentifier(element.name)) {
            bindingPropName = element.name.text;
        }

        if (bindingPropName !== propName || !element.initializer) {
            continue;
        }

        return element.initializer.getText(sourceFile);
    }

    return undefined;
}

export function serializeComponentDoc(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    {
        sourceFile,
        resolvedComponent,
        referencedArgNames,
    }: {
        sourceFile: SolidDocgenSourceFile;
        resolvedComponent: ResolvedComponent;
        referencedArgNames?: ReadonlySet<string>;
    }
): SolidComponentDoc | undefined {
    const { componentRef, propsType, symbol } = resolvedComponent;
    const exportName = componentRef.importName;

    if (!exportName) {
        return undefined;
    }

    const resolved = resolveAliasedSymbol(typescript, checker, symbol);
    const contextNode = resolved.valueDeclaration ?? resolved.getDeclarations()?.[0];

    if (!contextNode) {
        return undefined;
    }

    const allProperties = collectComponentProperties(typescript, propsType);
    const hasInterfaceHeritage = propsTypeHasInterfaceHeritage(typescript, propsType);
    const bulkExcluded = getBulkSourceExclusions(allProperties);
    const unionIfConditions = collectDiscriminatedUnionIfConditions(typescript, checker, propsType);
    const props: Record<string, SerializedProp> = {};

    for (const prop of allProperties) {
        if (!shouldIncludeComponentProp(prop, sourceFile, hasInterfaceHeritage, bulkExcluded, referencedArgNames)) {
            continue;
        }

        const propName = prop.getName();
        const unionPropTypes = resolveUnionPropType(typescript, checker, propsType, propName);
        const unionOptional = isPropOptionalInUnion(typescript, checker, propsType, propName);

        let isOptional: boolean;
        let serializedType: SerializedProp['type'];

        if (unionPropTypes !== undefined) {
            isOptional = unionOptional ?? false;
            serializedType = serializeUnionMemberTypes(
                typescript,
                checker,
                unionPropTypes,
                !isOptional,
                propName
            );
        }
        else {
            const resolvedProp = resolvePropDeclarationType(typescript, checker, prop, contextNode);

            isOptional = unionOptional ?? (
                !!(prop.flags & typescript.SymbolFlags.Optional)
                || !!(resolvedProp.type.flags & typescript.TypeFlags.Undefined)
            );
            serializedType = resolvedProp.serializedType
                ?? serializeType(typescript, checker, resolvedProp.type, !isOptional, propName);
        }

        const description = typescript.displayPartsToString(prop.getDocumentationComment(checker));
        const jsDocDefault = extractDefaultValueFromJsDoc(checker, prop);
        const destructuringDefault = extractDestructuringDefaultValue(
            typescript,
            contextNode,
            propName,
            sourceFile
        );
        const defaultValue = jsDocDefault ?? (
            destructuringDefault ? { value: destructuringDefault } : undefined
        );
        const conditionalIf = unionIfConditions.get(propName);

        props[propName] = {
            name: propName,
            ...(description ? { description } : {}),
            ...(defaultValue ? { defaultValue } : {}),
            ...(conditionalIf ? { if: conditionalIf } : {}),
            required: !isOptional,
            type: serializedType,
        };
    }

    const moduleSymbol = checker.getSymbolAtLocation(sourceFile);
    const exportSymbol = moduleSymbol
        ? checker.getExportsOfModule(moduleSymbol).find(candidate => candidate.getName() === exportName)
        : undefined;

    const displayName = componentRef.member
        ? componentRef.componentName
        : (exportSymbol?.getName() ?? componentRef.componentName);
    const description = typescript.displayPartsToString(resolved.getDocumentationComment(checker));
    const jsDocTags: Record<string, string[]> = {};
    for (const tag of resolved.getJsDocTags(checker)) {
        (jsDocTags[tag.name] ??= []).push(typescript.displayPartsToString(tag.text ?? []).trim());
    }
    const hasJsDocTags = Object.keys(jsDocTags).length > 0;

    return {
        displayName,
        exportName,
        filePath: componentRef.path ?? sourceFile.fileName,
        ...(description ? { description } : {}),
        ...(hasJsDocTags ? { jsDocTags } : {}),
        props,
    };
}
