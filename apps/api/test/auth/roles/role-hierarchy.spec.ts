import { hasRequiredUserRole } from "../../../src/auth/roles/role-hierarchy";

describe("role hierarchy", () => {
  describe("hasRequiredUserRole", () => {
    it("allows ADMIN when USER is required", () => {
      expect(hasRequiredUserRole("ADMIN", ["USER"])).toBe(true);
    });

    it("rejects USER when ADMIN is required", () => {
      expect(hasRequiredUserRole("USER", ["ADMIN"])).toBe(false);
    });

    it("allows when required list is empty", () => {
      expect(hasRequiredUserRole("USER", [])).toBe(true);
    });
  });
});
