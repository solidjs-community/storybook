interface ChipProps {
    label: string;
    tone?: 'neutral' | 'accent';
}

/** A small label, imported by its story through a barrel and a directory index. */
export function Chip(props: ChipProps) {
    return (
        <span
            data-tone={props.tone ?? 'neutral'}
            class="inline-flex items-center rounded-full border border-zinc-300 bg-white px-2.5 py-0.5 text-xs font-medium text-zinc-900"
        >
            {props.label}
        </span>
    );
}
