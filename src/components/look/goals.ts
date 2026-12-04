/* The 17 Goals as on the Results site (results/src/components/system-orgs/
 * model.ts): official colours, the short tile names and the ink colour for
 * text on a Goal fill. 0 = expenditure reported as Non-SDG (CEB code X00). */

export const goalColors: Record<number, string> = {
  1: "#e5243b",
  2: "#dda63a",
  3: "#4c9f38",
  4: "#c5192d",
  5: "#ff3a21",
  6: "#26bde2",
  7: "#fcc30b",
  8: "#a21942",
  9: "#fd6925",
  10: "#dd1367",
  11: "#fd9d24",
  12: "#bf8b2e",
  13: "#3f7e44",
  14: "#0a97d9",
  15: "#56c02b",
  16: "#00689d",
  17: "#19486a",
  0: "#625f5a",
};

/** Short goal names for tiles (the official icon wording, as on Results). */
export const goalShortNames: Record<number, string> = {
  1: "No poverty",
  2: "Zero hunger",
  3: "Good health",
  4: "Education",
  5: "Gender equality",
  6: "Clean water",
  7: "Clean energy",
  8: "Decent work",
  9: "Industry",
  10: "Reduced inequalities",
  11: "Sustainable cities",
  12: "Responsible consumption",
  13: "Climate action",
  14: "Life below water",
  15: "Life on land",
  16: "Peace and justice",
  17: "Partnerships",
  0: "Other mandated work",
};

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((index) => {
    const channel = parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** White on the fill when it reaches 4.5:1, else near-black. */
export function inkOn(hex: string) {
  return 1.05 / (luminance(hex) + 0.05) >= 4.5 ? "#ffffff" : "#1b1a18";
}
