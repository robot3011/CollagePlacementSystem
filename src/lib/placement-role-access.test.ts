import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL("../../drizzle/migrations/0004_restrict_role_checks_to_current_user.sql", import.meta.url),
  "utf8",
);

describe("placement role access migration", () => {
  it("restricts role checks to the authenticated user", () => {
    expect(migration.match(/SELECT auth\.uid\(\) = _user_id/g)).toHaveLength(2);
  });

  it("keeps role helpers unavailable to public and anonymous callers", () => {
    expect(migration.match(/REVOKE EXECUTE ON FUNCTION public\.(?:has_role|is_placement_staff)[^;]+FROM PUBLIC, anon;/g)).toHaveLength(2);
  });
});