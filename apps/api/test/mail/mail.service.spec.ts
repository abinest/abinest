import { ErrorCode } from "@abinest/contracts";
import { Logger } from "@nestjs/common";

import { MailService } from "../../src/mail/mail.service";
import { MailTemplateRegistry } from "../../src/mail/templates/template.registry";
import { type SystemSettingsService } from "../../src/system-settings/system-settings.service";

function setup(options: { enabled: boolean; appName?: string }) {
  const groups = {
    mail: { enabled: options.enabled },
    general: { appName: options.appName ?? "abinest" },
  };
  // Test double: the service reads only the "mail" and "general" groups.
  const settings = {
    get: (group: keyof typeof groups) => groups[group],
  } as unknown as SystemSettingsService;
  const transport = { send: jest.fn(async () => undefined) };
  const service = new MailService(transport, new MailTemplateRegistry(), settings);
  return { service, transport };
}

describe("MailService", () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("refuses to send while mail is disabled, without touching the transport", async () => {
    const { service, transport } = setup({ enabled: false });

    await expect(
      service.send({ to: "ada@example.com", subject: "Hi", html: "<p>Hi</p>", text: "Hi" }),
    ).rejects.toMatchObject({ code: ErrorCode.MAIL_DISABLED });
    expect(transport.send).not.toHaveBeenCalled();
  });

  it("refuses template sends while mail is disabled", async () => {
    const { service, transport } = setup({ enabled: false });

    await expect(
      service.sendTemplate({
        to: "ada@example.com",
        template: "notification",
        vars: { title: "T", body: "B" },
      }),
    ).rejects.toMatchObject({ code: ErrorCode.MAIL_DISABLED });
    expect(transport.send).not.toHaveBeenCalled();
  });

  it("renders the application name from general settings", async () => {
    const { service, transport } = setup({ enabled: true, appName: "Acme Chat" });

    await service.sendTemplate({
      to: "ada@example.com",
      template: "notification",
      vars: { title: "Hello", body: "World" },
    });

    expect(transport.send).toHaveBeenCalledTimes(1);
    const [sent] = transport.send.mock.calls[0] as unknown as [{ html: string; text: string }];
    expect(`${sent.html}${sent.text}`).toContain("Acme Chat");
  });

  it("renders the fixed system test message", async () => {
    const { service } = setup({ enabled: true, appName: "Acme Chat" });

    const rendered = await service.renderTemplate("system-test", { appName: "Acme Chat" });

    expect(rendered.subject).toBe("Acme Chat test email");
    expect(rendered.html).toContain("Your email settings work.");
    expect(rendered.text).toContain("— Acme Chat");
  });
});
