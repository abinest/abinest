import { SLUG_BASE_MAX_LENGTH, allocateSlug, slugifyName } from "../../src/common/slug";

describe("slugifyName", () => {
  it("transliterates Turkish letters and hyphenates words", () => {
    expect(slugifyName("İş Takibi", "project")).toBe("is-takibi");
    expect(slugifyName("ÇĞİÖŞÜ", "project")).toBe("cgiosu");
    expect(slugifyName("Iı", "project")).toBe("ii");
  });

  it("falls back when the name has no slug characters", () => {
    expect(slugifyName("!!!", "project")).toBe("project");
    expect(slugifyName("   ", "project")).toBe("project");
    expect(slugifyName("!!!", "workspace")).toBe("workspace");
    expect(slugifyName("!!!", "room")).toBe("room");
  });

  it("caps the base at 48 characters and drops a trailing hyphen", () => {
    expect(slugifyName("a".repeat(60), "project")).toBe("a".repeat(SLUG_BASE_MAX_LENGTH));
    expect(slugifyName(`${"a".repeat(47)}!!!b`, "project")).toBe("a".repeat(47));
  });
});

describe("allocateSlug", () => {
  it("reserves the create-screen slug", () => {
    expect(allocateSlug("new", [])).toBe("new-2");
  });

  it("reserves the order route slug", () => {
    expect(allocateSlug("order", [])).toBe("order-2");
  });

  it("suffixes when the base is taken", () => {
    expect(allocateSlug("genel", ["genel"])).toBe("genel-2");
  });
});
