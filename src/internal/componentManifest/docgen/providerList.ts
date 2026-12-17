/** Whether Storybook called the provider with a list of inputs (11.0.8+) rather than one input. */
export function isInputList<T>(value: T | readonly T[]): value is readonly T[] {
    return Array.isArray(value);
}

/**
 * Calls a list-shaped provider and guarantees one settled result per input, in the same order.
 * Mirrors core's `settleList` for pre-11.0.8 compatibility where that helper does not exist yet.
 */
export async function settleList<TInput, TOutput>(
    inputs: readonly TInput[],
    provider: (inputs: readonly TInput[]) => Promise<PromiseSettledResult<TOutput>[]>
): Promise<PromiseSettledResult<TOutput>[]> {
    if (inputs.length === 0) {
        return [];
    }

    try {
        const results = await provider(inputs);

        if (!Array.isArray(results) || results.length !== inputs.length) {
            const count = Array.isArray(results) ? results.length : String(results);

            throw new Error(
                `A provider gave ${ count } results for ${ inputs.length } inputs. It gives one result per input, in the order of the inputs.`
            );
        }

        return results;
    }
    catch (reason) {
        return inputs.map(() => ({ status: 'rejected', reason }));
    }
}

/** Combines our settled/computed payload for one entry with the downstream provider's result. */
export function mergeDownstream<TPayload extends object>(
    ours: TPayload | undefined,
    downstream: PromiseSettledResult<TPayload | undefined>
): PromiseSettledResult<TPayload | undefined> {
    if (downstream.status === 'rejected' || !ours) {
        return downstream;
    }

    return {
        status: 'fulfilled',
        value: downstream.value ? { ...downstream.value, ...ours } : ours,
    };
}
