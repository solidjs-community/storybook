import { render as solidRender } from '@solidjs/web';
import { global } from '@storybook/global';
import {
    createComponent,
    createMemo,
    createStore,
    Errored,
    flush,
    merge,
    onSettled,
} from 'solid-js';
import { definePreviewAddon } from 'storybook/internal/csf';

import { createApplyDecorators } from './shared/apply-decorators';
import { beforeAll } from './shared/before-all';
import { createDefaultRender } from './shared/default-render';
import { createMount } from './shared/mount';
import { createRenderToCanvas } from './shared/render-to-canvas';
import { createStoryState } from './shared/story-store';
import { decorators } from './shared/test-syntax-guard';

import type { ProjectAnnotations, Renderer } from 'storybook/internal/types';
import type { SolidComponent, SolidRenderer } from '../preview/public-api';
import type { SolidRendererRuntime, StoryThunk } from './shared/render-to-canvas';

const SOLID_RENDERER_ID = 'solid2' as const;

if (global.window) {
    global.window.STORYBOOK_ENV = SOLID_RENDERER_ID;
}

const parameters = {
    renderer: SOLID_RENDERER_ID,
};

function trackStory(story: StoryThunk): SolidRenderer['storyResult'] {
    return createMemo(story) as unknown as SolidRenderer['storyResult'];
}

const storyStore = createStoryState((initial: any) => {
    const [state, setStore] = createStore(initial);

    const setState = (update: (prev: any) => any) => {
        setStore(() => update(state));
    };

    return [state, setState];
});

const runtime: SolidRendererRuntime = {
    storyStore,
    render: solidRender,
    createComponent: createComponent as SolidRendererRuntime['createComponent'],
};

const applyDecorators = createApplyDecorators({ storyStore });
const mount = createMount({ storyStore, flush });
const render = createDefaultRender(runtime.createComponent);
const renderToCanvas = createRenderToCanvas({
    ...runtime,
    createStoryApp: ({ Story, showMain, showException, storyId }) => {
        const renderStory = () => createComponent(() => trackStory(Story), {});

        return (() => {
            onSettled(() => {
                showMain();
                storyStore.setRendered(storyId, true);

                return () => {
                    storyStore.setRendered(storyId, false);
                };
            });

            return createComponent(Errored, {
                fallback: (err: () => unknown, _reset: () => void) => {
                    const error = err() as Error;

                    showException(error);

                    return error as any;
                },
                children: renderStory(),
            });
        }) as SolidComponent;
    },
});

// Solid 2 calls `mergeProps` `merge`.
const mergeArgs = merge;

const previewAddon = definePreviewAddon({
    applyDecorators,
    beforeAll,
    decorators,
    mount,
    parameters,
    render,
    renderToCanvas,
} as unknown as ProjectAnnotations<Renderer>);

export {
    applyDecorators,
    beforeAll,
    decorators,
    mergeArgs,
    mount,
    parameters,
    previewAddon,
    render,
    renderToCanvas,
};
