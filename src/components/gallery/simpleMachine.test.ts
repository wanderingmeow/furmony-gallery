import { createRoot, createSignal, onCleanup } from "solid-js";
import { describe, expect, it } from "vitest";
import { createSimpleMachine } from "./simpleMachine";

// Two states, one of which can re-enter itself with a new input. That is the shape the gallery
// flow needs: a second picture fading in over the first while the first fade is still running.
type States = {
  idle: { value: null; to: "fading" };
  fading: {
    input: { src: string };
    value: string;
    to: "idle" | "fading";
  };
};

const machine = () =>
  createSimpleMachine<States>({
    initial: "idle",
    states: {
      idle: () => null,
      fading(input) {
        return input.src;
      },
    },
  });

// The library's `MachineNext` type excludes a state's own name, because a transition to the state
// already on screen is what it drops. This machine allows it, so the tests read the transition
// table directly.
const transitions = (m: ReturnType<typeof machine>) =>
  m.to as unknown as {
    fading: (input: { src: string }) => void;
    idle: () => void;
  };

describe("a state machine that runs its entry on every transition", () => {
  it("runs the entry again when the same state is entered with a new input", () => {
    const log: string[] = [];
    createRoot(() => {
      const m = createSimpleMachine<States>({
        initial: "idle",
        states: {
          idle: () => null,
          fading(input) {
            log.push(`enter ${input.src}`);
            onCleanup(() => log.push(`cleanup ${input.src}`));
            return input.src;
          },
        },
      });
      transitions(m).fading({ src: "a" });
      expect(m.type).toBe("fading");
      transitions(m).fading({ src: "b" });
      expect(m.type).toBe("fading");
      expect(log).toEqual(["enter a", "cleanup a", "enter b"]);
    });
  });

  it("does nothing when the same state is entered with the same input", () => {
    const log: string[] = [];
    createRoot(() => {
      const m = createSimpleMachine<States>({
        initial: "idle",
        states: {
          idle: () => null,
          fading(input) {
            log.push(`enter ${input.src}`);
            onCleanup(() => log.push(`cleanup ${input.src}`));
            return input.src;
          },
        },
      });
      transitions(m).fading({ src: "a" });
      expect(m.type).toBe("fading");
      transitions(m).fading({ src: "a" });
      expect(m.type).toBe("fading");
      expect(log).toEqual(["enter a"]);
    });
  });

  it("takes an object initial and reads the value of its entry", () => {
    createRoot(() => {
      const m = createSimpleMachine<States>({
        initial: { type: "fading", input: { src: "a" } },
        states: {
          idle: () => null,
          fading(input) {
            return input.src;
          },
        },
      });
      expect(m.type).toBe("fading");
      expect(m.value).toBe("a");
    });
  });

  it("is a callable accessor and exposes the transitions by state name", () => {
    createRoot(() => {
      const m = machine();
      expect(typeof m).toBe("function");
      expect(m.type).toBe("idle");
      expect(m().type).toBe("idle");
      expect(typeof transitions(m).fading).toBe("function");
      transitions(m).fading({ src: "a" });
      expect(m.type).toBe("fading");
      expect(m().value).toBe("a");
    });
  });

  it("does not track signals read inside a state function", () => {
    let entries = 0;
    createRoot(() => {
      const [tick, setTick] = createSignal(0);
      const m = createSimpleMachine<States>({
        initial: "idle",
        states: {
          idle: () => null,
          fading(input) {
            entries += 1;
            tick();
            return input.src;
          },
        },
      });
      transitions(m).fading({ src: "a" });
      expect(m.type).toBe("fading");
      expect(entries).toBe(1);
      setTick(1);
      expect(m.type).toBe("fading");
      expect(entries).toBe(1);
    });
  });

  it("does not treat inputs with different key names as the same", () => {
    const log: string[] = [];
    type KeysStates = {
      idle: { value: null; to: "fading" };
      fading: {
        input: { a?: string; b?: string };
        value: string;
        to: "idle" | "fading";
      };
    };
    createRoot(() => {
      const m = createSimpleMachine<KeysStates>({
        initial: "idle",
        states: {
          idle: () => null,
          fading() {
            log.push("enter");
            return "";
          },
        },
      });
      const go = m.to as unknown as {
        fading: (input: { a?: string; b?: string }) => void;
      };
      go.fading({ a: undefined });
      go.fading({ b: undefined });
      expect(log, "different key sets are a new input").toEqual([
        "enter",
        "enter",
      ]);
    });
  });

  it("cleans up the last state when its owner is disposed", () => {
    const log: string[] = [];
    const dispose = createRoot((dispose) => {
      const m = createSimpleMachine<States>({
        initial: "idle",
        states: {
          idle: () => null,
          fading(input) {
            log.push(`enter ${input.src}`);
            onCleanup(() => log.push(`cleanup ${input.src}`));
            return input.src;
          },
        },
      });
      transitions(m).fading({ src: "a" });
      expect(m.type).toBe("fading");
      return dispose;
    });
    expect(log).toEqual(["enter a"]);
    dispose();
    expect(log).toEqual(["enter a", "cleanup a"]);
  });
});
