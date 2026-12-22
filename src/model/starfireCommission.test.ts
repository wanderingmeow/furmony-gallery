// The commission type dict values are shown as status tags, in the language on screen.
import { afterEach, describe, expect, it } from "vitest";
import { setLocale } from "../i18n";
import { commissionTypeLabel } from "./starfireCommission";

afterEach(() => setLocale("zh"));

describe("commissionTypeLabel", () => {
  it("maps the official dict values in Simplified Chinese", () => {
    expect(commissionTypeLabel("1")).toBe("仅支持全装委托");
    expect(commissionTypeLabel("2")).toBe("支持全装/半装/单头委托");
    expect(commissionTypeLabel("3")).toBe("仅支持半装委托");
    expect(commissionTypeLabel("4")).toBe("仅支持单头委托");
    expect(commissionTypeLabel("5")).toBe("支持全装/单头委托");
  });

  it("answers in the language on screen", () => {
    setLocale("en");
    expect(commissionTypeLabel("2")).toBe("Full, half, or head only");
    setLocale("ja");
    expect(commissionTypeLabel("5")).toBe("フルスーツまたは頭のみ受付");
  });

  it("returns undefined for an unknown or missing value", () => {
    expect(commissionTypeLabel("99")).toBeUndefined();
    expect(commissionTypeLabel(undefined)).toBeUndefined();
  });

  it("returns undefined for prototype-chain names", () => {
    expect(commissionTypeLabel("toString")).toBeUndefined();
    expect(commissionTypeLabel("constructor")).toBeUndefined();
    expect(commissionTypeLabel("__proto__")).toBeUndefined();
  });
});
