import preview from '../../../.storybook/preview';

import { Counter } from '../interactions/Counter';

const meta = preview.meta({
    title: 'Tests/Controls',
    component: Counter,
    tags: ['autodocs'],
    args: {
        label: 'Clicks',
        initial: 0,
    },
});

/** No play function: `bun run check-ui` edits Controls and toggles toolbar tools on this story and its docs page. */
export const Default = meta.story({});
