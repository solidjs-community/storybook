import preview from '../../../.storybook/preview';

import { Chip } from './components';

const meta = preview.meta({
    title: 'Docgen/Barrel import',
    component: Chip,
    tags: ['autodocs'],
    args: {
        label: 'New',
    },
});

export const Default = meta.story({});
