import { warnDeprecated } from "../../../src/plugins/worker/warn-deprecated";

describe("warnDeprecated", () => {
  it("reports each function to the host once", () => {
    const host = { deprecatedCall: jest.fn() };

    warnDeprecated(host, "users.search", "0.4.0 Use `users.find`.");
    warnDeprecated(host, "users.search", "0.4.0 Use `users.find`.");
    warnDeprecated(host, "rooms.get", "0.5.0 Use `rooms.find`.");
    warnDeprecated(host, "users.search", "0.4.0 Use `users.find`.");

    expect(host.deprecatedCall.mock.calls).toEqual([
      ["users.search", "0.4.0 Use `users.find`."],
      ["rooms.get", "0.5.0 Use `rooms.find`."],
    ]);
  });
});
