import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("./profit-calculator.js", import.meta.url), "utf8");
const context = { globalThis: {} };
vm.runInNewContext(source, context, { filename: "profit-calculator.js" });
const calculateProfit = context.globalThis.TRAPAProfitCalculator.calculateProfit;

test("calculates sales, costs, profit and margin for a profitable batch", () => {
  assert.deepEqual({ ...calculateProfit({ sellingPrice: 150, unitCost: 80, quantity: 10, otherCosts: 100 }) },
    { valid: true, sales: 1500, totalCosts: 900, profit: 600, margin: 40 });
});

test("reports a loss when costs exceed sales", () => {
  const result = calculateProfit({ sellingPrice: 50, unitCost: 60, quantity: 2, otherCosts: 5 });
  assert.equal(result.profit, -25);
  assert.equal(result.margin, -25);
});

test("handles zero quantity and avoids dividing by zero", () => {
  const result = calculateProfit({ sellingPrice: 100, unitCost: 40, quantity: 0, otherCosts: 0 });
  assert.equal(result.valid, true);
  assert.equal(result.sales, 0);
  assert.equal(result.margin, null);
});

test("includes other batch costs even when no items are sold", () => {
  const result = calculateProfit({ sellingPrice: 100, unitCost: 40, quantity: 0, otherCosts: 25 });
  assert.equal(result.totalCosts, 25);
  assert.equal(result.profit, -25);
});

test("rejects negative, non-finite and fractional-quantity inputs", () => {
  for (const input of [
    { sellingPrice: -1, unitCost: 1, quantity: 1, otherCosts: 0 },
    { sellingPrice: 1, unitCost: 1, quantity: 1.5, otherCosts: 0 },
    { sellingPrice: NaN, unitCost: 1, quantity: 1, otherCosts: 0 },
    { sellingPrice: 1, unitCost: Infinity, quantity: 1, otherCosts: 0 }
  ]) assert.equal(calculateProfit(input).valid, false);
});

test("rejects arithmetic overflow instead of displaying infinite totals", () => {
  const result = calculateProfit({ sellingPrice: Number.MAX_VALUE, unitCost: 0, quantity: 2, otherCosts: 0 });
  assert.equal(result.valid, false);
  assert.match(result.error, /too large/i);
});
