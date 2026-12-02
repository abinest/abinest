import { ErrorCode } from "@abinest/contracts";
import { Logger } from "@nestjs/common";
import nodemailer from "nodemailer";

import { SmtpMailTransport } from "../../../src/mail/transports/smtp.mail-transport";
import { type SystemSettingsService } from "../../../src/system-settings/system-settings.service";

jest.mock("nodemailer", () => ({
  __esModule: true,
  default: { createTransport: jest.fn() },
}));

interface MailGroup {
  enabled: boolean;
  host: string | null;
  port: number;
  secure: boolean;
  user: string;
  password: string | undefined;
  from: string;
}

const createTransport = jest.mocked(nodemailer.createTransport);
const message = { to: "ada@example.com", subject: "Hi", html: "<p>Hi</p>", text: "Hi" };

function setup(overrides: Partial<MailGroup> = {}) {
  const mail: MailGroup = {
    enabled: true,
    host: "smtp-a",
    port: 587,
    secure: false,
    user: "",
    password: undefined,
    from: "abinest <noreply@example.com>",
    ...overrides,
  };
  const sendMail = jest.fn(async () => ({}));
  const close = jest.fn();
  // Minimal nodemailer transporter: only the members the transport calls.
  createTransport.mockImplementation(() => ({ sendMail, close }) as never);
  // Test double: the transport reads only the "mail" group, on every build.
  const settings = { get: () => mail } as unknown as SystemSettingsService;
  return { transport: new SmtpMailTransport(settings), mail, sendMail, close };
}

function lastOptions(): Record<string, unknown> {
  return createTransport.mock.calls.at(-1)?.[0] as Record<string, unknown>;
}

describe("SmtpMailTransport", () => {
  beforeEach(() => {
    createTransport.mockReset();
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("builds nothing until the first send", () => {
    setup();
    expect(createTransport).not.toHaveBeenCalled();
  });

  it("sends with the stored host and sender", async () => {
    const { transport, sendMail } = setup();

    await transport.send(message);

    expect(lastOptions()).toMatchObject({ host: "smtp-a", port: 587, secure: false });
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ from: "abinest <noreply@example.com>", to: "ada@example.com" }),
    );
  });

  it("reuses the transporter until mail settings change, then rebuilds", async () => {
    const { transport, mail, close } = setup();
    await transport.send(message);
    await transport.send(message);
    expect(createTransport).toHaveBeenCalledTimes(1);

    mail.host = "smtp-b";
    transport.onSettingsChanged({ group: "mail" });
    await transport.send(message);

    expect(close).toHaveBeenCalledTimes(1);
    expect(createTransport).toHaveBeenCalledTimes(2);
    expect(lastOptions()).toMatchObject({ host: "smtp-b" });
  });

  it("ignores changes to other groups", async () => {
    const { transport, close } = setup();
    await transport.send(message);

    transport.onSettingsChanged({ group: "security" });
    await transport.send(message);

    expect(close).not.toHaveBeenCalled();
    expect(createTransport).toHaveBeenCalledTimes(1);
  });

  it("connects without authentication when the user is empty", async () => {
    const { transport } = setup({ user: "", password: "ignored" });

    await transport.send(message);

    expect(lastOptions().auth).toBeUndefined();
  });

  it("authenticates with the stored user and password", async () => {
    const { transport } = setup({ user: "mailer", password: "hunter2-long" });

    await transport.send(message);

    expect(lastOptions().auth).toEqual({ user: "mailer", pass: "hunter2-long" });
  });

  it("authenticates with an empty password when it is unreadable", async () => {
    const { transport } = setup({ user: "mailer", password: undefined });

    await transport.send(message);

    expect(lastOptions().auth).toEqual({ user: "mailer", pass: "" });
  });

  it("maps an SMTP rejection to MAIL_SEND_FAILED without the password", async () => {
    const { transport, sendMail } = setup({ user: "mailer", password: "hunter2-long" });
    sendMail.mockRejectedValue(new Error("535 Authentication failed"));

    const error = await transport.send(message).then(
      () => undefined,
      (thrown: unknown) => thrown as { code?: string; message?: string },
    );

    expect(error?.code).toBe(ErrorCode.MAIL_SEND_FAILED);
    expect(JSON.stringify(error)).not.toContain("hunter2-long");
    expect(error?.message).not.toContain("hunter2-long");
  });
});
