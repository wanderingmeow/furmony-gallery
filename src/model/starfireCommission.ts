// Starfire's shop API answers commission types as dict values. These are the official labels from
// the site's `commission_type` dictionary, translated for the language on screen.
import { tr } from "../i18n";

type CommissionKey =
  | "commission.fullSuitOnly"
  | "commission.fullHalfHead"
  | "commission.halfSuitOnly"
  | "commission.headOnly"
  | "commission.fullOrHead";

const COMMISSION_KEY = new Map<string, CommissionKey>([
  ["1", "commission.fullSuitOnly"],
  ["2", "commission.fullHalfHead"],
  ["3", "commission.halfSuitOnly"],
  ["4", "commission.headOnly"],
  ["5", "commission.fullOrHead"],
]);

/** The label for a commission type dict value, or undefined when the value is unknown. */
export function commissionTypeLabel(
  value: string | undefined,
): string | undefined {
  if (!value) return undefined;
  const key = COMMISSION_KEY.get(value);
  return key ? tr(key) : undefined;
}
