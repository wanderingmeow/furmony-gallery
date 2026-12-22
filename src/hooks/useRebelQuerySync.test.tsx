// The rebel query has to survive a navigation to a detail page: the router writes the new history
// URL only after the transition settles, so the sync must wait for `isRouting` to fall.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "solid-js/web";
import { Route, Router, useNavigate } from "@solidjs/router";
import { useRebelQuerySync } from "./useRebelQuerySync";
import { rebellionMode, setRebellionMode } from "../stores/displayStore";
import { settled } from "../testSetup";

let dispose: (() => void) | undefined;
let host: HTMLDivElement;

function Root() {
  useRebelQuerySync();
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => navigate("/detail/125", { scroll: false })}
    >
      go
    </button>
  );
}

beforeEach(() => {
  window.history.replaceState({}, "", "/");
  setRebellionMode(false);
  host = document.createElement("div");
  document.body.appendChild(host);
  dispose = render(
    () => (
      <Router base="" root={Root}>
        <Route path="/" />
        <Route path="/detail/:id" />
      </Router>
    ),
    host,
  );
});

afterEach(() => {
  dispose?.();
  host?.remove();
  setRebellionMode(false);
});

describe("useRebelQuerySync", () => {
  it("keeps rebel in the URL after navigating to a detail page", async () => {
    setRebellionMode(true);
    await settled();
    expect(window.location.search).toContain("rebel");
    host.querySelector("button")!.click();
    await vi.waitFor(() => {
      expect(window.location.pathname).toBe("/detail/125");
      expect(window.location.search).toContain("rebel");
    });
  });

  it("does not add rebel while the mode is off", async () => {
    host.querySelector("button")!.click();
    await vi.waitFor(() => {
      expect(window.location.pathname).toBe("/detail/125");
    });
    await settled();
    expect(window.location.search).not.toContain("rebel");
  });

  it("removes rebel and turns the mode off after navigating", async () => {
    setRebellionMode(true);
    host.querySelector("button")!.click();
    await vi.waitFor(() => {
      expect(window.location.pathname).toBe("/detail/125");
      expect(window.location.search).toContain("rebel");
    });
    setRebellionMode(false);
    expect(window.location.search).not.toContain("rebel");
    expect(rebellionMode()).toBe(false);
  });
});
