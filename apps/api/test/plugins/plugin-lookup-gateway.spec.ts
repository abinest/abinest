import { PluginLookupGateway } from "../../src/plugins/plugin-lookup-gateway";

const user = { id: "u1", email: "ada@example.com", name: "Ada", avatarUpdatedAt: null, bot: false };
const emptyPage = { data: [], nextCursor: null, hasMore: false };

function handlers() {
  return {
    lookupUsers: jest.fn().mockResolvedValue([user]),
    searchUsers: jest.fn().mockResolvedValue([user]),
    getProject: jest.fn().mockResolvedValue(null),
    listProjectMembers: jest.fn().mockResolvedValue(emptyPage),
    getRoom: jest.fn().mockResolvedValue(null),
    listRoomParticipants: jest.fn().mockResolvedValue(emptyPage),
  };
}

describe("PluginLookupGateway", () => {
  it("forwards every lookup with its arguments after configure", async () => {
    const gateway = new PluginLookupGateway();
    const fns = handlers();
    gateway.configure(fns);

    await expect(gateway.lookupUsers(["u1"])).resolves.toEqual([user]);
    await expect(gateway.searchUsers("ada")).resolves.toEqual([user]);
    await expect(gateway.getProject("p1")).resolves.toBeNull();
    await expect(gateway.listProjectMembers("p1", { limit: 10 })).resolves.toEqual(emptyPage);
    await expect(gateway.getRoom("r1")).resolves.toBeNull();
    await expect(gateway.listRoomParticipants("r1", { cursor: "c1" })).resolves.toEqual(emptyPage);

    expect(fns.lookupUsers).toHaveBeenCalledWith(["u1"]);
    expect(fns.searchUsers).toHaveBeenCalledWith("ada");
    expect(fns.getProject).toHaveBeenCalledWith("p1");
    expect(fns.listProjectMembers).toHaveBeenCalledWith("p1", { limit: 10 });
    expect(fns.getRoom).toHaveBeenCalledWith("r1");
    expect(fns.listRoomParticipants).toHaveBeenCalledWith("r1", { cursor: "c1" });
  });

  it("throws before configure", () => {
    const gateway = new PluginLookupGateway();

    expect(() => gateway.lookupUsers(["u1"])).toThrow(/not configured/);
    expect(() => gateway.listRoomParticipants("r1")).toThrow(/not configured/);
  });

  it("rejects when the configured handler rejects", async () => {
    const gateway = new PluginLookupGateway();
    const fns = handlers();
    fns.listProjectMembers.mockRejectedValue(new Error("PROJECT_NOT_FOUND"));
    gateway.configure(fns);

    await expect(gateway.listProjectMembers("missing")).rejects.toThrow("PROJECT_NOT_FOUND");
  });
});
