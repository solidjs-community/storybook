import {
    MAX_UNWRAP_DEPTH,
    resolveAliasedSymbol,
    SOLID_COMPONENT_TYPE_ALIASES,
} from './typeUtils';

import type { ComponentRef, ResolvedComponent } from '../types';
import type {
    SolidDocgenSourceFile,
    SolidDocgenType,
    SolidDocgenTypeChecker,
    SolidDocgenTypeScript,
} from './tsContract';

export function resolvePropsFromComponentType(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    componentType: SolidDocgenType
): SolidDocgenType | undefined {
    const callSigs = componentType.getCallSignatures();

    if (callSigs.length > 0) {
        const sig = callSigs[0];

        if (sig) {
            if (sig.parameters.length === 0) {
                return checker.getVoidType();
            }

            const propsParam = sig.parameters[0];

            if (propsParam) {
                const propsType = checker.getTypeOfSymbol(propsParam);

                if (!(propsType.flags & typescript.TypeFlags.Any)) {
                    return propsType;
                }
            }
        }
    }

    for (const sig of componentType.getConstructSignatures()) {
        const propsSym = checker.getPropertyOfType(sig.getReturnType(), 'props');

        if (propsSym) {
            const propsType = checker.getTypeOfSymbol(propsSym);

            if (!(propsType.flags & typescript.TypeFlags.Any)) {
                return propsType;
            }
        }
    }

    const aliasSymbol = componentType.aliasSymbol;

    if (aliasSymbol && componentType.aliasTypeArguments?.length === 1) {
        const aliasName = aliasSymbol.getName();

        if (SOLID_COMPONENT_TYPE_ALIASES.test(aliasName)) {
            const propsTypeArg = componentType.aliasTypeArguments[0];

            if (propsTypeArg && !(propsTypeArg.flags & typescript.TypeFlags.Any)) {
                return propsTypeArg;
            }
        }
    }

    return undefined;
}

/** Resolves the props of the component a source file exports. */
export function resolveFromComponentFile(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    componentSourceFile: SolidDocgenSourceFile,
    exportName: string,
    componentRef: ComponentRef
): ResolvedComponent | undefined {
    const moduleSymbol = checker.getSymbolAtLocation(componentSourceFile);

    if (!moduleSymbol) {
        return undefined;
    }

    const exportSymbol = exportName === 'default'
        ? checker.getExportsOfModule(moduleSymbol).find(e => e.getName() === 'default')
        : checker.getExportsOfModule(moduleSymbol).find(e => e.getName() === exportName);

    if (!exportSymbol) {
        return undefined;
    }

    // A barrel's `export { Button } from './Button'` is an alias: the component is declared where it points.
    const symbol = resolveAliasedSymbol(typescript, checker, exportSymbol);

    if (!symbol.valueDeclaration) {
        return undefined;
    }

    const componentType = checker.getTypeOfSymbolAtLocation(symbol, symbol.valueDeclaration);
    const propsType = resolvePropsFromComponentType(typescript, checker, componentType);

    if (!propsType) {
        return undefined;
    }

    return {
        componentRef,
        propsType,
        symbol,
    };
}

export function isSolidComponentType(
    typescript: SolidDocgenTypeScript,
    checker: SolidDocgenTypeChecker,
    type: SolidDocgenType,
    depth = 0
): boolean {
    if (depth > MAX_UNWRAP_DEPTH) {
        return false;
    }

    const callSigs = type.getCallSignatures();

    if (callSigs.length > 0) {
        return true;
    }

    const typeString = checker.typeToString(type);

    if (/(?:Component|VoidComponent|ParentComponent|FlowComponent)</.test(typeString)) {
        return true;
    }

    const symbol = type.getSymbol();

    if (symbol) {
        const declarations = symbol.getDeclarations();

        if (declarations?.some(
            decl => typescript.isFunctionDeclaration(decl)
                || typescript.isArrowFunction(decl)
                || typescript.isFunctionExpression(decl)
        )) {
            return true;
        }
    }

    return false;
}
