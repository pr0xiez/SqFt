import { describe, expect, it } from "vitest";
import { crewText } from "@/lib/schedule/workOrder";

describe("crewText", () => {
  it.each([
    "Check 13 treads, then cut 12.50 × 8.25 ft of carpet.",
    "Install 1,200 sq ft with 12.75 ft runs.",
    "Leave 2 extra boxes in garage. Check moisture below 12.50%.",
    "Room 10.50 x 12.25",
    "Check 13 oak treads; cut first riser",
  ])("keeps quantities in %s", (input) => {
    expect(crewText(input)).toBe(input);
  });

  it("keeps thousands grouped and preserves neighboring work instructions", () => {
    expect(
      crewText(
        "Fit nosings, quoted 1,900.50, tape doors — deposit 300;use 2-inch cleats"
      )
    ).toBe("Fit nosings; tape doors; use 2-inch cleats");
  });

  it.each([
    ["Check for moisture, check payable to office", "Check for moisture"],
    ["Bring adhesive — labor 5 per sq. ft.", "Bring adhesive"],
    ["Grand total is 2500. Match the bullnose.", "Match the bullnose."],
    ["Total of 2500. Leave mats.", "Leave mats."],
    ["Paying 500 on completion.", null],
    ["Materials 750; check #4433; use side gate", "use side gate"],
    [
      "Cut 8 ft boards.\n1,725.77\nCheck the stairs.",
      "Cut 8 ft boards.\nCheck the stairs.",
    ],
  ])("separates payment language from instructions in %s", (input, expected) => {
    expect(crewText(input)).toBe(expected);
  });

  // QA's 29 schedule notes. Assert the entire surviving instruction, including measurements.
  it.each([
    [
      "13 oak treads; balance subfloor before laying LVP",
      "13 oak treads; balance subfloor before laying LVP",
    ],
    [
      "Use 1/4-round trim, no charge for closet threshold",
      "Use 1/4-round trim",
    ],
    [
      "Homeowner paid deposit — leave 2 extra boxes in garage",
      "leave 2 extra boxes in garage",
    ],
    [
      "Do not mention $5,752 price on site; use 2-inch cleats in hall",
      "use 2-inch cleats in hall",
    ],
    [
      "Balance the subfloor. Stagger joints by 8 inches.",
      "Balance the subfloor. Stagger joints by 8 inches.",
    ],
    [
      "Keep 10% extra for waste. Check moisture below 12%.",
      "Keep 10% extra for waste. Check moisture below 12%.",
    ],
    [
      "Charge the saw batteries before arrival.",
      "Charge the saw batteries before arrival.",
    ],
    [
      "Install 13 treads total. Match the bullnose.",
      "Install 13 treads total. Match the bullnose.",
    ],
    ["Collect a check for 1,725.77 before starting.", null],
    ["Quoted 5,752.58 for oak. Use side entrance.", "Use side entrance."],
    ["Labor 4.25/sq ft. Bring the jamb saw.", "Bring the jamb saw."],
    ["Materials 3.50/sqft; labor 2.25/ft².", null],
    ["Do not discuss $5,752.58. Leave two boxes.", "Leave two boxes."],
    ["Deposit: 1,725.77 USD. Tape doorways.", "Tape doorways."],
    [
      "Homeowner paid deposit. Leave 2 extra boxes in garage.",
      "Leave 2 extra boxes in garage.",
    ],
    [
      "Use 1/4-round trim; no charge for closet threshold",
      "Use 1/4-round trim",
    ],
    [
      "No charge for closet threshold;use 2-inch cleats in hall",
      "use 2-inch cleats in hall",
    ],
    ["Collect $1,725.77 at start. Fit 13 treads.", "Fit 13 treads."],
    ["Call Bill before unloading.", "Call Bill before unloading."],
    [
      "Verify moisture content below 12 percent.",
      "Verify moisture content below 12 percent.",
    ],
    ["Balance due: 5752.58. Cut under doors.", "Cut under doors."],
    ["Allowance 476.38 for stair kit. Fit all nosings.", "Fit all nosings."],
    ["COD 1725.77. Park by side gate.", "Park by side gate."],
    ["Total: $5,752.58; deposit: $1,725.77.", null],
    ["Price agreed. 5,752.58 due on completion.", null],
    ["Labor: 4.75 per square foot. Glue in hall.", "Glue in hall."],
    ["Deposit due. 1,725.77", null],
    ["Collect cheque for 1,725.77. Bring adhesive.", "Bring adhesive."],
    [
      "Fit 13 treads. No charge for closet threshold. Use 2-inch cleats in hall.",
      "Fit 13 treads. Use 2-inch cleats in hall.",
    ],
  ])("%s", (input, expected) => {
    expect(crewText(input)).toBe(expected);
  });
});
