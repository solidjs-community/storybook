import { convert, type DocgenInfo as StorybookDocgenInfo } from 'storybook/internal/docs-tools';

import type { SolidComponentDoc } from './types';
import type { StrictArgTypes, StrictInputType } from 'storybook/internal/types';

// Maps Solid component-meta output to Storybook argTypes.
function toSbType(prop: SolidComponentDoc['props'][string]) {
    return convert({
        type: {
            name: prop.type.name,
            raw: prop.type.raw ?? prop.type.name,
            ...(prop.type.value !== undefined ? { value: prop.type.value } : {}),
        },
        required: prop.required,
        description: prop.description ?? '',
        defaultValue: prop.defaultValue ?? { value: '' },
    } satisfies StorybookDocgenInfo);
}

export function solidComponentDocToArgTypesData(doc: SolidComponentDoc): StrictArgTypes {
    return Object.fromEntries(
        Object.entries(doc.props).map(([name, prop]) => {
            const sbType = toSbType(prop);
            const argType: StrictInputType = {
                name,
                description: prop.description ?? '',
                type: sbType
                    ? { required: prop.required, ...sbType }
                    : { name: 'other', value: prop.type.name, required: prop.required },
                table: {
                    type: { summary: prop.type.raw ?? prop.type.name },
                    ...(prop.defaultValue
                        ? { defaultValue: { summary: prop.defaultValue.value } }
                        : {}),
                },
            };

            if (prop.if) {
                argType.if = prop.if;
            }

            return [name, argType];
        })
    );
}
