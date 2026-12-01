/**
 * A preset is a configuration that enables developers to quickly set up and
 * customize their environment with a specific set of features, functionalities, or integrations.
 *
 * @see https://storybook.js.org/docs/addons/writing-presets
 * @see https://storybook.js.org/docs/api/main-config/main-config
 */
import { fileURLToPath } from 'node:url';
import { mergeConfig } from 'vite';

import {
    resolveSolidRendererEntry,
    resolveSolidVersion,
    SOLID_1_RENDERER_IMPORT,
    SOLID_2_RENDERER_IMPORT,
    SOLID_PREVIEW_ADDON_IMPORT,
} from '../internal/solidVersion';

import { isFrameworkDocgenEnabled } from './docgenOption';

import type { Options, PresetProperty } from 'storybook/internal/types';
import type { StorybookConfig } from './public-api';

/** Force a single copy of Solid packages (renderer + app + linked deps). */
const SOLID_DEDUPE_PACKAGES = [
    'solid-js',
    '@solidjs/web',
    '@solidjs/signals',
    '@solidjs/router',
    '@solidjs/meta',
] as const;

function mergeSolidDedupe(existing?: string | readonly string[]): string[] {
    const base = Array.isArray(existing) ? existing : [];

    return [...new Set([...base, ...SOLID_DEDUPE_PACKAGES])];
}

/**
 * Configures Storybook's internal features.
 *
 * @see https://storybook.js.org/docs/api/main-config/main-config-core
 */
export const core: PresetProperty<'core', StorybookConfig> = {
    builder: import.meta.resolve('@storybook/builder-vite'),
    renderer: import.meta.resolve('storybook-solidjs-vite/renderer'),
};

/**
 * Core defaults `features.docgenServer` with `presets.apply('isDocgenProviderEnabled', false)`,
 * which calls this with Storybook's options. Docgen is on unless `framework.options.docgen` is false.
 */
export async function isDocgenProviderEnabled(_existing: unknown, { presets }: Options): Promise<boolean> {
    return isFrameworkDocgenEnabled(await presets.apply('framework'));
}

/**
 * Enable the components manifest, docgen server, and CSF 4 test syntax by default.
 * `framework.options.docgen: false` turns off `docgenServer` so Controls /
 * Docs / manifest stop using the Solid component-meta worker. It is set here too, after
 * `existing`, so a preset that ran earlier cannot turn docgen back on; `features` in the user's
 * main config still wins, as it applies after this preset.
 *
 * @see https://storybook.js.org/docs/api/main-config/main-config-features
 */
export const features: PresetProperty<'features', StorybookConfig> = async(
    existing = {},
    options: Options
) => ({
    componentsManifest: true,
    experimentalTestSyntax: true,
    ...existing,
    docgenServer: await isDocgenProviderEnabled(existing, options),
});

/**
 * Customize Storybook's Vite setup when using the Vite builder.
 *
 * @see https://storybook.js.org/docs/api/main-config/main-config-vite-final
 */
export const viteFinal: StorybookConfig['viteFinal'] = async(config, { configDir }) => {
    const solidVersion = await resolveSolidVersion(configDir);
    const solid1Entry = fileURLToPath(
        import.meta.resolve(SOLID_1_RENDERER_IMPORT)
    );
    const solid2Entry = fileURLToPath(
        import.meta.resolve(SOLID_2_RENDERER_IMPORT)
    );
    const solidRendererEntry = fileURLToPath(
        import.meta.resolve(resolveSolidRendererEntry(solidVersion))
    );
    const previewAddonEntry = fileURLToPath(
        import.meta.resolve(SOLID_PREVIEW_ADDON_IMPORT)
    );
    const inactiveRendererImport = solidVersion === 1
        ? SOLID_2_RENDERER_IMPORT
        : SOLID_1_RENDERER_IMPORT;
    const inactiveRendererEntry = solidVersion === 1
        ? solid2Entry
        : solid1Entry;
    const rendererAlias = [
        { find: SOLID_PREVIEW_ADDON_IMPORT, replacement: solidRendererEntry },
        { find: previewAddonEntry, replacement: solidRendererEntry },
        { find: inactiveRendererImport, replacement: solidRendererEntry },
        { find: inactiveRendererEntry, replacement: solidRendererEntry },
    ];

    const optimizeDeps = {
        ...config.optimizeDeps,
        exclude: [
            ...(config.optimizeDeps?.exclude ?? []),
            'storybook-solidjs-vite',
        ],
    };

    return mergeConfig(config, {
        optimizeDeps,
        resolve: {
            ...config.resolve,
            alias: Array.isArray(config.resolve?.alias)
                ? [...config.resolve.alias, ...rendererAlias]
                : {
                    ...config.resolve?.alias,
                    [SOLID_PREVIEW_ADDON_IMPORT]: solidRendererEntry,
                    [previewAddonEntry]: solidRendererEntry,
                    [inactiveRendererImport]: solidRendererEntry,
                    [inactiveRendererEntry]: solidRendererEntry,
                },
            dedupe: mergeSolidDedupe(config.resolve?.dedupe),
        },
    });
};
