import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const files = [
  ["downloads/business-starter-kit/price-list-template.csv", ["Business Name","Contact Details","Product or Service","Description","Price (ZAR)","Availability","Notes"]],
  ["downloads/business-starter-kit/invoice-template.csv", ["Invoice Number","Invoice Date","Due Date","Business Name","Business Contact","Customer Name","Customer Contact","Item Description","Quantity","Unit Price (ZAR)","Line Total (ZAR)","Subtotal (ZAR)","Discount (ZAR)","Total Due (ZAR)","Payment Status","Payment Instructions"]],
  ["downloads/business-starter-kit/customer-order-tracker.csv", ["Order Number","Order Date","Customer Name","Phone or Email","Product or Service","Quantity","Unit Price (ZAR)","Order Total (ZAR)","Collection or Delivery","Customer Notes","Order Status","Payment Status"]],
  ["downloads/business-starter-kit/daily-sales-tracker.csv", ["Date","Sale Reference","Product or Service","Quantity","Sales Amount (ZAR)","Payment Method","Payment Status","Expense Description","Expense Amount (ZAR)","Daily Notes"]],
  ["downloads/business-starter-kit/business-launch-checklist.csv", ["Task","Area","Priority","Target Date","Status","Owner","Notes"]],
  ["downloads/business-starter-kit/daily-cashbook.csv", ["Date","Opening Cash (ZAR)","Cash Sales (ZAR)","Electronic Sales (ZAR)","Other Cash Received (ZAR)","Cash Expenses (ZAR)","Cash Withdrawals (ZAR)","Expected Closing Cash (ZAR)","Counted Closing Cash (ZAR)","Difference (ZAR)","Notes"]]
];

function parseCsvLine(line) {
  const cells = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') { value += '"'; i++; }
      else if (char === '"') quoted = false;
      else value += char;
    } else if (char === '"') {
      assert.equal(value, "", "Quote must begin at the start of a CSV cell");
      quoted = true;
    } else if (char === ",") {
      cells.push(value);
      value = "";
    } else value += char;
  }
  assert.equal(quoted, false, "CSV row contains an unclosed quoted cell");
  cells.push(value);
  return cells;
}

for (const [path, expectedHeaders] of files) {
  const source = (await readFile(path, "utf8")).replace(/^\uFEFF/, "").trimEnd();
  const lines = source.split(/\r?\n/);
  assert.ok(lines.length >= 2, path + " must include a header and at least one example row");
  const rows = lines.map(parseCsvLine);
  assert.deepEqual(rows[0], expectedHeaders, path + " has unexpected or reordered columns");
  assert.equal(new Set(rows[0]).size, rows[0].length, path + " contains duplicate column names");
  for (const [index, row] of rows.entries()) {
    assert.equal(row.length, expectedHeaders.length, path + " row " + (index + 1) + " has an inconsistent number of columns");
  }
  console.log("PASS " + path + " (" + (rows.length - 1) + " example rows)");
}
