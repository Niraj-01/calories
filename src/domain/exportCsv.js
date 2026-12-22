// CSV for spreadsheets. Text starting with = + - @ is a formula to Excel and
// Sheets, so a food named "=HYPERLINK(...)" is written as plain text.
export function csvCell(value) {
  let s = String(value ?? "");
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const HEAD = ["Date", "Meal", "Food", "Brand", "Amount", "Unit", "Calories", "Protein (g)", "Carbs (g)", "Fat (g)", "Fibre (g)"];

export function logToCsv(range) {
  const rows = [HEAD];
  for (const date of Object.keys(range).sort()) {
    for (const e of range[date]) {
      rows.push([date, e.meal || "", e.name || "", e.brand || "", e.servingAmount ?? "", e.servingUnit || "", e.calories || 0, e.protein || 0, e.carbs || 0, e.fat || 0, e.fiber || 0]);
    }
  }
  // The BOM makes Excel read accents and Devanagari correctly.
  return `\ufeff${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}`;
}
