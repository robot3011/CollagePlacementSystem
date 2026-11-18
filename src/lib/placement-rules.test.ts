import { describe, expect, it } from "vitest";
import { campusEligibility } from "./placement-rules";

const base = { cgpa: 8, cutoff: 7, targetTier: "core" as const, acceptedTiers: [] };

describe("campus placement rules", () => {
  it("blocks a core-placed student from mass drives", () => {
    expect(campusEligibility({ ...base, targetTier: "mass", acceptedTiers: ["core"] }).ok).toBe(false);
  });
  it("lets a core-placed student apply to dream drives", () => {
    expect(campusEligibility({ ...base, targetTier: "dream", acceptedTiers: ["core"] }).ok).toBe(true);
  });
  it("blocks any student with two accepted offers", () => {
    expect(campusEligibility({ ...base, targetTier: "dream", acceptedTiers: ["mass", "core"] }).ok).toBe(false);
  });
  it("blocks students below the CGPA cutoff", () => {
    expect(campusEligibility({ ...base, cgpa: 6.9 }).ok).toBe(false);
  });
});
