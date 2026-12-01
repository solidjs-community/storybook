import { loadCsf } from 'storybook/internal/csf-tools';
import { describe, expect, it } from 'vitest';

import { collectCsfArgNames } from '../../internal/componentManifest/collectCsfArgNames';

describe('collectCsfArgNames', () => {
    it('records every static arg key, including computed string, template and numeric keys', () => {
        const csf = loadCsf(`
            const key = 'dynamic';

            export default { title: 'Example/Button', args: { label: 'Hi', 'aria-label': 'Label' } };

            export const Primary = {
                args: { ['size']: 'lg', [\`tone\`]: 'warm', 1: 'one', [key]: 'skipped' },
            };
        `, { makeTitle: () => 'Component' }).parse();

        expect([...collectCsfArgNames(csf)].sort()).toEqual(['1', 'aria-label', 'label', 'size', 'tone']);
    });
});
