import { normalizeClientAddress } from "../../src/rate-limit/client-address";

describe("normalizeClientAddress", () => {
  it.each([
    ["192.0.2.1", "192.0.2.1"],
    ["::ffff:192.0.2.1", "192.0.2.1"],
    ["::FFFF:c000:202", "192.0.2.2"],
    ["2001:db8:1:2:aaaa:bbbb:cccc:dddd", "2001:db8:1:2::/64"],
    ["2001:0DB8:0001:0002::1", "2001:db8:1:2::/64"],
    ["2001:db8::1", "2001:db8:0:0::/64"],
    ["fe80::1%en0", "fe80:0:0:0::/64"],
    ["::1", "0:0:0:0::/64"],
  ])("normalizes %s", (ip, expected) => {
    expect(normalizeClientAddress(ip)).toBe(expected);
  });

  it.each([undefined, "", "not-an-address", "192.0.2.1:443", "x".repeat(10_000)])(
    "puts %p in the shared bucket",
    (ip) => {
      expect(normalizeClientAddress(ip)).toBe("unknown");
    },
  );
});
