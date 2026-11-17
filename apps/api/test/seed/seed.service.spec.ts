import { Logger } from "@nestjs/common";

import { SeedService } from "../../src/seed/seed.service";
import { type RuntimeSeed } from "../../src/seed/seed.types";

describe("SeedService", () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("runs a later step when an earlier step writes nothing", async () => {
    const calls: string[] = [];
    const steps: RuntimeSeed[] = [
      {
        name: "first",
        run: () => {
          calls.push("first");
          return Promise.resolve();
        },
      },
      {
        name: "second",
        run: () => {
          calls.push("second");
          return Promise.resolve();
        },
      },
    ];

    await new SeedService(steps).onModuleInit();

    expect(calls).toEqual(["first", "second"]);
  });
});
