import { SLUG_BASE_MAX_LENGTH, slugifyProjectName } from "../../src/projects/slug";

describe("slugifyProjectName", () => {
  it("transliterates Turkish letters and hyphenates words", () => {
    expect(slugifyProjectName("İş Takibi")).toBe("is-takibi");
    expect(slugifyProjectName("ÇĞİÖŞÜ")).toBe("cgiosu");
    expect(slugifyProjectName("Iı")).toBe("ii");
  });

  it("falls back when the name has no slug characters", () => {
    expect(slugifyProjectName("!!!")).toBe("project");
    expect(slugifyProjectName("   ")).toBe("project");
  });

  it("caps the base at 48 characters and drops a trailing hyphen", () => {
    expect(slugifyProjectName("a".repeat(60))).toBe("a".repeat(SLUG_BASE_MAX_LENGTH));
    expect(slugifyProjectName(`${"a".repeat(47)}!!!b`)).toBe("a".repeat(47));
  });
});
