import { getPrintHole } from 'storybook/internal/docs-tools/snippets';
import { describe, expect, it } from 'vitest';

import '../../renderer/docs';

describe('docs printer registration', () => {
    it('registers the Solid printer for preview snippets', () => {
        expect(getPrintHole()?.({ kind: 'attr', arg: 'label' }, 'Go')).toBe('label="Go"');
    });
});
