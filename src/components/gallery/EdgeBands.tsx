// The band stays mounted at the end of the list so the browser can drop its cursor.

export function EdgeBands(props: {
  turns: (delta: number) => boolean;
  onStep: (delta: number) => void;
}) {
  return (
    <>
      <div
        class={`pic-edge pic-edge-prev no-pick ${props.turns(-1) ? "turns" : ""}`}
        aria-hidden="true"
        onClick={() => props.onStep(-1)}
      />
      <div
        class={`pic-edge pic-edge-next no-pick ${props.turns(1) ? "turns" : ""}`}
        aria-hidden="true"
        onClick={() => props.onStep(1)}
      />
    </>
  );
}
