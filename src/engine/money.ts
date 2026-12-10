import Decimal from "decimal.js";

// Same arithmetic as Python's default Decimal context (28 digits, half-even), so the
// engine matches reference/sec16_reference.py to the paisa. Half-up only at output.
export const D = Decimal.clone({ precision: 28, rounding: Decimal.ROUND_HALF_EVEN });
export type Dec = InstanceType<typeof D>;

export const money = (x: Decimal.Value): string => new D(x).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);

const INR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });
export const inr = (x: Decimal.Value): string => INR.format(Number(money(x)));
