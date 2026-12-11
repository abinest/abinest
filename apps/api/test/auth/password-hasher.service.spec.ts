import { ErrorCode } from "@abinest/contracts";
import * as argon2 from "argon2";

import { PasswordHasher } from "../../src/auth/password-hasher.service";

jest.mock("argon2", () => ({ hash: jest.fn(), verify: jest.fn() }));

const BUSY = { code: ErrorCode.RATE_LIMITED, retryAfterSeconds: 5 };

describe("PasswordHasher", () => {
  let hasher: PasswordHasher;
  let running: { resolve: () => void; reject: (error: Error) => void }[];

  const verify = () => hasher.verify("stored-hash", "password");
  const flush = () => jest.advanceTimersByTimeAsync(0);

  beforeEach(() => {
    jest.useFakeTimers();
    hasher = new PasswordHasher();
    running = [];
    jest.mocked(argon2.verify).mockReset();
    jest.mocked(argon2.verify).mockImplementation(
      () =>
        new Promise<boolean>((resolve, reject) => {
          running.push({ resolve: () => resolve(true), reject });
        }),
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("runs two operations at a time and the waiting ones in turn", async () => {
    const results = [verify(), verify(), verify()];
    await flush();
    expect(running).toHaveLength(2);

    running[0].resolve();
    await flush();
    expect(running).toHaveLength(3);

    running[1].resolve();
    running[2].resolve();
    await expect(Promise.all(results)).resolves.toEqual([true, true, true]);
  });

  it("rejects at once when 20 operations are already waiting", async () => {
    for (let index = 0; index < 22; index += 1) {
      void verify().catch(() => undefined);
    }

    await expect(verify()).rejects.toMatchObject(BUSY);
    await flush();
    expect(running).toHaveLength(2);
  });

  it("rejects an operation that waited 5 seconds and does not run it later", async () => {
    const first = [verify(), verify()];
    const late = expect(verify()).rejects.toMatchObject(BUSY);
    await jest.advanceTimersByTimeAsync(5_000);
    await late;

    running[0].resolve();
    running[1].resolve();
    await Promise.all(first);

    expect(running).toHaveLength(2);
  });

  it("frees the slot when an operation fails", async () => {
    const failed = expect(verify()).rejects.toThrow("broken hash");
    void verify();
    await flush();
    running[0].reject(new Error("broken hash"));
    await failed;

    void verify();
    await flush();

    expect(running).toHaveLength(3);
  });
});
