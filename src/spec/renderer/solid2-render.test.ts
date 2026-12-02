// @vitest-environment happy-dom
import { createRenderEffect } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import { applyDecorators, mount, renderToCanvas } from '../../renderer/solid2';

/**
 * Drives the Solid 2 renderer the way the Storybook preview does: `mount` writes the
 * latest args and globals into the stores, then `renderToCanvas` mounts or updates.
 * The story is a plain DOM node bound to `args.label`, so no JSX transform is needed.
 */
function setup(decorator: (storyFn: () => unknown, context: any) => unknown) {
    const canvasElement = document.createElement('div');

    canvasElement.id = 'storybook-root';
    document.body.append(canvasElement);

    const showMain = vi.fn();
    const showException = vi.fn();
    const storyFn = (context: any) => {
        const button = document.createElement('button');

        createRenderEffect(
            () => String(context.args.label),
            (label) => {
                button.textContent = label;
            }
        );

        return button;
    };
    const decorated = applyDecorators(storyFn as any, [decorator as any]);

    const update = async(args: object, globals: object) => {
        const context: any = { id: 'button--primary', forceRemount: false, canvas: canvasElement, args, globals };

        context.originalStoryFn = storyFn;
        context.renderToCanvas = () => renderToCanvas({
            id: context.id,
            storyContext: context,
            storyFn: () => decorated(context),
            showMain,
            showException,
        } as any, canvasElement as any);

        await mount(context)();
        await new Promise<void>(resolve => setTimeout(resolve, 0));
    };

    return { canvasElement, showException, update };
}

describe('Solid 2 renderToCanvas', () => {
    it('keeps the story live when a global that a decorator reads changes', async() => {
        // A built-in toolbar decorator (outline, background, grid) reads `context.globals` this way.
        const seen: unknown[] = [];
        const { canvasElement, showException, update } = setup((storyFn, context: { globals: { outline: boolean } }) => {
            seen.push(context.globals.outline);

            return storyFn();
        });

        await update({ label: 'Button' }, { outline: false });
        expect(canvasElement.innerHTML).toBe('<button>Button</button>');

        await update({ label: 'Button' }, { outline: true });
        expect(seen.at(-1)).toBe(true);
        expect(canvasElement.innerHTML).toBe('<button>Button</button>');

        // The first update must not detach the DOM from the args store.
        await update({ label: 'Changed' }, { outline: true });
        expect(canvasElement.innerHTML).toBe('<button>Changed</button>');
        expect(showException).not.toHaveBeenCalled();
    });
});
