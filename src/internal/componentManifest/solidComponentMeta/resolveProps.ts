export {
    collectComponentProperties,
    collectDiscriminatedUnionIfConditions,
    isPropOptionalInUnion,
    resolveUnionPropType,
    trySerializeDiscriminatedUnion,
    trySerializeDiscriminatedUnionEnumFromMembers,
} from './discriminatedUnion';

export {
    getBulkSourceExclusions,
    propsTypeHasInterfaceHeritage,
    shouldIncludeComponentProp,
} from './domProps';

export {
    isSolidComponentType,
    resolveFromComponentFile,
    resolvePropsFromComponentType,
} from './resolvePaths';

export { serializeComponentDoc } from './serializeComponentDoc';

export {
    resolvePropDeclarationType,
    serializeType,
    serializeUnionMemberTypes,
} from './serializeType';

export type {
    SolidDocgenTypeChecker,
    SolidDocgenTypeScript,
} from './tsContract';
