import { For } from "solid-js";
import { AntIcon } from "./AntIcon";
import { CHEVRON } from "./icons";

export interface SelectOption<V extends string> {
  value: V;
  label: string;
}

/**
 * A native select styled like the panel's other inputs. The browser owns the popup, so it works
 * with a keyboard, a screen reader and the phone's own picker without a second layer of code.
 */
export function Select<V extends string>(props: {
  value: () => V;
  onChange: (v: V) => void;
  options: readonly SelectOption<V>[];
  label: string;
  class?: string;
}) {
  return (
    <div class={`relative ${props.class ?? ""}`}>
      <select
        aria-label={props.label}
        class="w-full appearance-none rounded-lg border border-border bg-surface
               px-2.5 py-2 pr-8 text-xs text-ink
               focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
        value={props.value()}
        onChange={(e) => props.onChange(e.currentTarget.value as V)}
      >
        <For each={props.options}>
          {(option) => <option value={option.value}>{option.label}</option>}
        </For>
      </select>
      <span
        class="pointer-events-none absolute inset-y-0 right-2 flex items-center text-muted"
        aria-hidden="true"
      >
        <AntIcon icon={CHEVRON} size={12} />
      </span>
    </div>
  );
}
