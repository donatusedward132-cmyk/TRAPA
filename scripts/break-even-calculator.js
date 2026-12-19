(function (root) {
  "use strict";
  function calculateBreakEven(input) {
    const values = [input.fixedCosts, input.sellingPrice, input.variableCost];
    if (!values.every(Number.isFinite) || values.some(value => value < 0)) {
      return { valid: false, error: "Enter finite, non-negative amounts." };
    }
    const contribution = input.sellingPrice - input.variableCost;
    if (!Number.isFinite(contribution)) return { valid: false, error: "These figures are too large to calculate safely." };
    if (contribution <= 0) {
      return { valid: false, error: "Your selling price must be higher than the variable cost per item." };
    }
    const exactUnits = input.fixedCosts / contribution;
    const units = Math.ceil(exactUnits);
    const revenue = units * input.sellingPrice;
    if (![exactUnits, units, revenue].every(Number.isFinite)) {
      return { valid: false, error: "These figures are too large to calculate safely." };
    }
    return {
      valid: true,
      contributionPerItem: contribution,
      exactUnits,
      units,
      revenue,
      contributionMargin: input.sellingPrice > 0 ? contribution / input.sellingPrice * 100 : null
    };
  }
  root.TRAPABreakEvenCalculator = Object.freeze({ calculateBreakEven });
})(globalThis);
