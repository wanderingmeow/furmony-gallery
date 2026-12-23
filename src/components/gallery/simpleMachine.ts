// A state machine that runs a state's entry function on every transition, including a transition
// to the state already on screen. The library's signal compares states by name, so `fading(A)` →
// `fading(B)` is dropped. Here the signal compares the state name and its input fields: the same
// state with a new input recomputes the memo, disposes the previous owner (running its `onCleanup`),
// and runs the new entry function. The same state with the same input is left alone.
import { createMemo, createSignal, untrack, type Accessor } from "solid-js";
import type {
  MachineInitial,
  MachineNext,
  MachineOptions,
  MachineState,
  StatesBase,
} from "@solid-primitives/state-machine";

type Payload<T extends StatesBase<keyof T>> = {
  type: keyof T;
  input: unknown;
};

function initialPayload<T extends StatesBase<keyof T>>(
  initial: MachineInitial<T>,
): Payload<T> {
  if (typeof initial === "object") {
    return { type: initial.type as keyof T, input: initial.input };
  }
  return { type: initial as keyof T, input: undefined };
}

// Same type and the same input fields is a no-op. A same-type transition that carries a new input
// (a second picture fading in) is a real transition and must run.
function samePayload<T extends StatesBase<keyof T>>(
  a: Payload<T>,
  b: Payload<T>,
): boolean {
  if (a.type !== b.type) return false;
  if (a.input === b.input) return true;
  if (
    !a.input ||
    !b.input ||
    typeof a.input !== "object" ||
    typeof b.input !== "object"
  )
    return false;
  const aKeys = Object.keys(a.input);
  const bKeys = Object.keys(b.input);
  if (aKeys.length !== bKeys.length) return false;
  const aRecord = a.input as Record<string, unknown>;
  const bRecord = b.input as Record<string, unknown>;
  return aKeys.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(bRecord, key) &&
      aRecord[key] === bRecord[key],
  );
}

/**
 * A small replacement for `createMachine` that keeps the same callable accessor and state-name
 * transition methods. The difference is the signal's equality: a state re-entered with a new input
 * runs its entry function again, and a transition to the same state is not dropped by name alone.
 */
export function createSimpleMachine<T extends StatesBase<keyof T>>(
  options: MachineOptions<T>,
): Accessor<MachineState<T, keyof T>> & MachineState<T, keyof T> {
  const [raw, setRaw] = createSignal<Payload<T>>(
    initialPayload(options.initial),
    { equals: samePayload },
  );

  // `to` is both the transition function and the table of transitions by state name, matching
  // the library's `MachineNext` shape.
  const transition = (next: keyof T, input?: unknown): void => {
    setRaw({ type: next, input });
  };
  const to = transition as unknown as MachineNext<T, keyof T>;

  for (const key of Object.keys(options.states)) {
    (to as Record<string, (input?: unknown) => void>)[key] = (
      input?: unknown,
    ) => transition(key as keyof T, input);
  }

  const current = createMemo<MachineState<T, keyof T>>(() => {
    const { type, input } = raw();
    // The entry function may read signals of its own (a picture box's height, for one). Those
    // reads must not become dependencies of this memo, or the entry would re-run whenever one of
    // them changes.
    const entry = options.states[type] as (
      input: unknown,
      next: unknown,
    ) => MachineState<T, keyof T>["value"];
    return {
      type,
      value: untrack(() => entry(input, to)),
      to,
    } as MachineState<T, keyof T>;
  });

  // The memo is the accessor; attaching properties to it is how the library exposes its state.
  // eslint-disable-next-line solid/reactivity -- the accessor is read by callers, not here
  Object.defineProperties(current, {
    type: { get: () => current().type },
    value: { get: () => current().value },
    to: { value: to },
  });
  return current as Accessor<MachineState<T, keyof T>> &
    MachineState<T, keyof T>;
}
