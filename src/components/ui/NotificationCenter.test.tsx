// The notification panel prints the studio's display id and the status word that matches the
// notification's kind. The router is stood in for so the panel can be rendered alone.
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "solid-js/web";
import { settled } from "../../testSetup";
import type { ListingChange } from "../../stores/notificationStore";
import { NotificationCenter } from "./NotificationCenter";

const { notifications, removed } = vi.hoisted(() => ({
  notifications: [] as ListingChange[],
  removed: [] as number[],
}));

vi.mock("../../stores/notificationStore", () => ({
  getNotifications: () => notifications,
  removeNotification: (uid: number) => removed.push(uid),
}));
vi.mock("@solidjs/router", () => ({ useNavigate: () => () => {} }));

let dispose: (() => void) | undefined;
let host: HTMLDivElement;

function mount(items: ListingChange[]): void {
  notifications.length = 0;
  notifications.push(...items);
  host = document.createElement("div");
  document.body.appendChild(host);
  dispose = render(() => <NotificationCenter />, host);
}

const expand = () => host.querySelector<HTMLButtonElement>("button")!;

function rowContaining(text: string): HTMLButtonElement {
  const row = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.textContent?.includes(text),
  );
  if (!row) throw new Error(`no notification row mentions ${text}`);
  return row;
}

afterEach(() => {
  dispose?.();
  host?.remove();
  removed.length = 0;
});

describe("NotificationCenter rows", () => {
  it("shows a lock notification with the FID display id", async () => {
    mount([
      {
        uid: 1,
        id: 117,
        fid: "FID.000117",
        name: "炽澄",
        kind: "lock",
        isLocked: true,
      },
    ]);
    expand().click();
    await settled();
    const row = rowContaining("炽澄");
    expect(row.textContent).toContain("#117");
    expect(row.textContent).toContain("已锁定");
  });

  it("shows an adoption notification with the FID display id", async () => {
    mount([
      {
        uid: 2,
        id: 108,
        fid: "FID.000108",
        name: "哈尔德",
        kind: "adoption",
        isAdopted: true,
      },
    ]);
    expand().click();
    await settled();
    const row = rowContaining("哈尔德");
    expect(row.textContent).toContain("#108");
    expect(row.textContent).toContain("已领养");
  });
});
