import { MailService } from "../../../src/mail/mail.service";
import { MailTemplateRegistry } from "../../../src/mail/templates/template.registry";
import { type SystemSettingsService } from "../../../src/system-settings/system-settings.service";

function mailService(appName: string) {
  const groups = { mail: { enabled: true }, general: { appName } };
  const settings = {
    get: (group: keyof typeof groups) => groups[group],
  } as unknown as SystemSettingsService;
  return new MailService({ send: jest.fn() }, new MailTemplateRegistry(), settings);
}

describe.each(["email-verification", "password-reset"] as const)("%s mail", (template) => {
  it("shows the code, the application name and the validity, without a link", async () => {
    const rendered = await mailService("Acme Chat").renderTemplate(template, {
      appName: "Acme Chat",
      code: "042917",
    });

    for (const body of [rendered.html, rendered.text]) {
      expect(body).toContain("042917");
      expect(body).toContain("Acme Chat");
      expect(body).toContain("15 minutes");
    }
    expect(rendered.html).not.toMatch(/<a[\s>]/);
    expect(rendered.text).not.toMatch(/https?:\/\//);
    expect(rendered.subject).toContain("Acme Chat");
    expect(rendered.subject).not.toContain("042917");
  });

  it("escapes the application name in HTML", async () => {
    const rendered = await mailService("<b>x</b>").renderTemplate(template, {
      appName: "<b>x</b>",
      code: "000001",
    });

    expect(rendered.html).not.toContain("<b>x</b>");
  });
});
