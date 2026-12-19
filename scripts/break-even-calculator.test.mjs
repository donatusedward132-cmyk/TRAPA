import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("./break-even-calculator.js", import.meta.url), "utf8");
const context = { globalThis: {} };
vm.runInNewContext(source, context, { filename: "break-even-calculator.js" });
const calculate = context.globalThis.TRAPABreakEvenCalculator.calculateBreakEven;

test("calculates contribution and rounds required units up", () => {
  const result = calculate({ fixedCosts: 1000, sellingPrice: 100, variableCost: 60 });
  assert.deepEqual({ ...result }, {
    valid: true, contributionPerItem: 40, exactUnits: 25, units: 25,
    revenue: 2500, contributionMargin: 40
  });
});

test("rounds a fractional break-even quantity up to a whole item", () => {
  const result = calculate({ fixedCosts: 101, sellingPrice: 50, variableCost: 30 });
  assert.equal(result.exactUnits, 5.05);
  assert.equal(result.units, 6);
  assert.equal(result.revenue, 300);
});

test("zero fixed costs require zero units", () => {
  const result = calculate({ fixedCosts: 0, sellingPrice: 50, variableCost: 20 });
  assert.equal(result.valid, true);
  assert.equal(result.units, 0);
  assert.equal(result.revenue, 0);
});

test("rejects a selling price equal to or below variable cost", () => {
  for (const sellingPrice of [60, 40]) {
    assert.equal(calculate({ fixedCosts: 100, sellingPrice, variableCost: 60 }).valid, false);
  }
});

test("rejects negative, non-finite and overflow inputs", () => {
  assert.equal(calculate({ fixedCosts: -1, sellingPrice: 100, variableCost: 20 }).valid, false);
  assert.equal(calculate({ fixedCosts: NaN, sellingPrice: 100, variableCost: 20 }).valid, false);
  assert.equal(calculate({ fixedCosts: Number.MAX_VALUE, sellingPrice: 1e-300, variableCost: 0 }).valid, false);
});
