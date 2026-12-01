import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { getPresets } from 'storybook/internal/common';
import { describe, expect, it, vi } from 'vitest';

import * as solidPreset from '../../framework/preset';
import { features } from '../../framework/preset';

import type { Options } from 'storybook/internal/types';

const require = createRequire(import.meta.url);

/**
 * Resolves `features.docgenServer` the way Storybook does: core's default, then this preset, then
 * the user's main config, each applied through the real presets.
 */
async function resolveDocgenServer(framework: unknown, main: Record<string, unknown> = {}) {
    const presets = await getPresets([
        {
            type: 'virtual',
            name: 'core-default',
            // The default of core's `common-preset`, which is what calls `isDocgenProviderEnabled`.
            features: async(existing: object, options: Options) => ({
                ...existing,
                docgenServer: await options.presets.apply('isDocgenProviderEnabled', false),
            }),
        },
        { type: 'virtual', name: 'solid', ...solidPreset },
        { type: 'virtual', name: 'main', framework, ...main },
    ] as never, { configDir: '/project/.storybook' } as never);

    return ((await presets.apply('features', {})) as { docgenServer: boolean }).docgenServer;
}

/** What core asks the preset: `presets.apply('isDocgenProviderEnabled', false)`, with Storybook's options. */
async function resolveDocgenProviderEnabled(framework: unknown) {
    const presets = await getPresets([
        { type: 'virtual', name: 'solid', ...solidPreset },
        { type: 'virtual', name: 'main', framework },
    ] as never, { configDir: '/project/.storybook' } as never);

    return presets.apply('isDocgenProviderEnabled', false);
}

describe('features preset', () => {
    it('keeps docgenServer on by default', async() => {
        const presets = {
            apply: vi.fn().mockResolvedValue('storybook-solidjs-vite'),
        };

        const result = await (features as Function)({}, { presets });

        expect(result.docgenServer).toBe(true);
        expect(result.experimentalDocgenServer).toBeUndefined();
        expect(presets.apply).toHaveBeenCalledWith('framework');
    });

    it('turns docgenServer off when framework.options.docgen is false', async() => {
        const presets = {
            apply: vi.fn().mockResolvedValue({
                name: 'storybook-solidjs-vite',
                options: { docgen: false },
            }),
        };

        const result = await (features as Function)(
            { docgenServer: true },
            { presets }
        );

        expect(result.docgenServer).toBe(false);
    });
});

describe('features.docgenServer through Storybook presets', () => {
    it('pins that core still defaults the flag from the isDocgenProviderEnabled preset', () => {
        // The tests below stand in for core's default; this fails when core stops asking for it.
        const commonPreset = join(
            dirname(require.resolve('storybook/package.json')),
            'dist/core-server/presets/common-preset.js'
        );

        expect(readFileSync(commonPreset, 'utf8')).toContain('presets.apply("isDocgenProviderEnabled"');
    });

    it('answers core\'s isDocgenProviderEnabled with the framework option', async() => {
        expect(await resolveDocgenProviderEnabled('storybook-solidjs-vite')).toBe(true);
        expect(await resolveDocgenProviderEnabled({ name: 'storybook-solidjs-vite', options: {} })).toBe(true);
        expect(await resolveDocgenProviderEnabled({ name: 'storybook-solidjs-vite', options: { docgen: false } })).toBe(false);
    });

    it('is on for a framework given by name', async() => {
        expect(await resolveDocgenServer('storybook-solidjs-vite')).toBe(true);
    });

    it('is on when framework.options leaves docgen out', async() => {
        expect(await resolveDocgenServer({ name: 'storybook-solidjs-vite', options: {} })).toBe(true);
    });

    it('is off when framework.options.docgen is false', async() => {
        expect(await resolveDocgenServer({ name: 'storybook-solidjs-vite', options: { docgen: false } })).toBe(false);
    });

    it('lets the main config turn docgenServer off', async() => {
        expect(await resolveDocgenServer('storybook-solidjs-vite', { features: { docgenServer: false } })).toBe(false);
    });
});
