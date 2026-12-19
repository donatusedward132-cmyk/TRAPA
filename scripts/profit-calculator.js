(function (root) {
  "use strict";
  function calculateProfit(input) {
    const values = [input.sellingPrice, input.unitCost, input.quantity, input.otherCosts];
    if (!values.every(Number.isFinite) || values.some(value => value < 0) || !Number.isInteger(input.quantity)) {
      return { valid: false, error: "Enter finite, non-negative amounts and a whole-number quantity." };
    }
    const sales = input.sellingPrice * input.quantity;
    const totalCosts = input.unitCost * input.quantity + input.otherCosts;
    const profit = sales - totalCosts;
    if (![sales, totalCosts, profit].every(Number.isFinite)) {
      return { valid: false, error: "These figures are too large to calculate safely." };
    }
    return {
      valid: true,
      sales,
      totalCosts,
      profit,
      margin: sales > 0 ? profit / sales * 100 : null
    };
  }
  root.TRAPAProfitCalculator = Object.freeze({ calculateProfit });
})(globalThis);
