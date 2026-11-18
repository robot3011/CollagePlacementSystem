export type PlacementTier = "mass" | "core" | "dream";

export const tierRank: Record<PlacementTier, number> = { mass: 1, core: 2, dream: 3 };
export const tierLabel: Record<PlacementTier, string> = {
  mass: "Mass Recruiter · Tier 1",
  core: "Core Company · Tier 2",
  dream: "Dream Company · Tier 3",
};

export interface EligibilityInput {
  cgpa: number;
  cutoff: number;
  targetTier: PlacementTier;
  acceptedTiers: PlacementTier[];
  alreadyApplied?: boolean;
}

export function campusEligibility(input: EligibilityInput): { ok: boolean; reason?: string } {
  if (input.alreadyApplied) return { ok: false, reason: "Already applied" };
  if (input.acceptedTiers.length >= 2)
    return { ok: false, reason: "Two accepted campus offers reached" };
  if (input.cgpa < input.cutoff) return { ok: false, reason: `Requires CGPA ${input.cutoff}` };
  const highest = Math.max(0, ...input.acceptedTiers.map((t) => tierRank[t]));
  if (highest > tierRank[input.targetTier])
    return { ok: false, reason: "Below your accepted offer's tier" };
  return { ok: true };
}
