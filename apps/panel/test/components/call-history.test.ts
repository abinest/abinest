import {
  type CallOutcome,
  type MessageCall,
  type Notification,
  type RoomKind,
} from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { DOMWrapper, flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { NText } from "naive-ui";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import NotificationBell from "@/components/layout/NotificationBell.vue";
import SystemMessageRow from "@/components/rooms/SystemMessageRow.vue";
import { i18n } from "@/plugins/i18n";

const inbox = vi.hoisted(() => ({ list: vi.fn(), markRead: vi.fn() }));
vi.mock("@/api/notifications.api", () => ({ notificationsApi: inbox }));

type Locale = "en" | "tr";

const ada = { name: "Ada", email: "ada@example.com" };
const answeredAt = "2026-05-01T10:00:00.000Z";

function call(outcome: CallOutcome, overrides: Partial<MessageCall> = {}): MessageCall {
  return {
    id: "c1",
    outcome,
    callerId: "ada",
    answeredAt: outcome === "COMPLETED" ? answeredAt : null,
    endedAt: "2026-05-01T10:04:12.000Z",
    ...overrides,
  };
}

function row(summary: MessageCall | null, viewerId: string, roomKind: RoomKind = "PRIVATE") {
  return mount(SystemMessageRow, {
    props: {
      event: "CALL",
      actor: ada,
      subject: null,
      body: "",
      time: "10:04",
      call: summary,
      viewerId,
      roomKind,
    },
    global: { plugins: [i18n] },
  });
}

describe("CALL system message row", () => {
  const cases: [CallOutcome, "caller" | "callee", Record<Locale, string>][] = [
    ["COMPLETED", "caller", { en: "Outgoing voice call", tr: "Giden sesli arama" }],
    ["COMPLETED", "callee", { en: "Incoming voice call from Ada", tr: "Gelen sesli arama: Ada" }],
    ["MISSED", "caller", { en: "Your call wasn't answered", tr: "Aramanız yanıtsız kaldı" }],
    ["MISSED", "callee", { en: "Missed call from Ada", tr: "Cevapsız arama: Ada" }],
    ["DECLINED", "caller", { en: "Your call was declined", tr: "Aramanız reddedildi" }],
    [
      "DECLINED",
      "callee",
      { en: "You declined a call from Ada", tr: "Gelen aramayı reddettiniz: Ada" },
    ],
    ["CANCELLED", "caller", { en: "You cancelled your call", tr: "Aramanızı iptal ettiniz" }],
    ["CANCELLED", "callee", { en: "Missed call from Ada", tr: "Cevapsız arama: Ada" }],
  ];

  describe.each(["en", "tr"] as const)("in %s", (locale) => {
    beforeEach(() => {
      i18n.global.locale.value = locale;
    });

    it.each(cases)("describes a %s call to the %s", (outcome, side, expected) => {
      const wrapper = row(call(outcome), side === "caller" ? "ada" : "bora");

      expect(wrapper.get(".system-message-text").text()).toBe(expected[locale]);
      expect(wrapper.get(".system-message-time").text()).toBe("10:04");
    });

    it.each([
      ["has no call summary", null],
      ["is completed without an answer time", call("COMPLETED", { answeredAt: null })],
    ])("falls back to the generic sentence when it %s", (_label, summary) => {
      const wrapper = row(summary, "bora");

      expect(wrapper.get(".system-message-text").text()).toBe(
        locale === "en" ? "Voice call" : "Sesli arama",
      );
    });
  });

  it.each([
    ["COMPLETED", "ada", "lucide-phone-outgoing", "success"],
    ["COMPLETED", "bora", "lucide-phone-incoming", "success"],
    ["MISSED", "bora", "lucide-phone-missed", "error"],
    ["CANCELLED", "bora", "lucide-phone-missed", "error"],
    ["MISSED", "ada", "lucide-phone-outgoing", null],
    ["CANCELLED", "ada", "lucide-phone-outgoing", null],
    ["DECLINED", "ada", "lucide-phone-off", null],
    ["DECLINED", "bora", "lucide-phone-off", null],
  ] as const)(
    "marks a %s call seen by %s with its icon and tone",
    (outcome, viewer, icon, tone) => {
      const wrapper = row(call(outcome), viewer);
      const tile = wrapper.get(".call-record-icon");

      expect(tile.find(`svg.${icon}`).exists()).toBe(true);
      // Naive paints a tone through its theme variable, so the prop is what carries it.
      const text = wrapper
        .findAllComponents(NText)
        .find((item) => item.classes().includes("call-record-icon"));
      expect(text?.props("type")).toBe(tone ?? "default");
    },
  );

  it("is a record without avatar or controls", () => {
    const wrapper = row(call("MISSED"), "bora");

    expect(wrapper.find("button").exists()).toBe(false);
    expect(wrapper.find(".person-avatar").exists()).toBe(false);
  });

  it("uses the caller's email when they have no name", () => {
    i18n.global.locale.value = "en";
    const wrapper = mount(SystemMessageRow, {
      props: {
        event: "CALL",
        actor: { name: null, email: "ada@example.com" },
        subject: null,
        body: "",
        time: "10:04",
        call: call("MISSED"),
        viewerId: "bora",
      },
      global: { plugins: [i18n] },
    });

    expect(wrapper.text()).toContain("Missed call from ada@example.com");
  });
});

describe("group CALL system message row", () => {
  const toneOf = (wrapper: ReturnType<typeof row>) =>
    wrapper
      .findAllComponents(NText)
      .find((item) => item.classes().includes("call-record-icon"))
      ?.props("type");

  const others: [CallOutcome, string, "success" | "default", Record<Locale, string>][] = [
    [
      "COMPLETED",
      "lucide-phone-incoming",
      "success",
      { en: "Ada started a voice call", tr: "Ada sesli arama başlattı" },
    ],
    [
      "MISSED",
      "lucide-phone",
      "default",
      { en: "Ada's call wasn't answered", tr: "Ada kişisinin araması yanıtsız kaldı" },
    ],
    [
      "DECLINED",
      "lucide-phone-off",
      "default",
      { en: "Ada's call was declined", tr: "Ada kişisinin araması reddedildi" },
    ],
    [
      "CANCELLED",
      "lucide-phone",
      "default",
      { en: "Ada cancelled a call", tr: "Ada aramasını iptal etti" },
    ],
  ];

  it.each(others)(
    "words a %s call alike for everyone but the caller, with no missed marking",
    (outcome, icon, tone, expected) => {
      for (const locale of ["en", "tr"] as const) {
        i18n.global.locale.value = locale;
        for (const viewer of ["bora", "deniz"]) {
          const wrapper = row(call(outcome), viewer, "GROUP");

          expect(wrapper.get(".system-message-text").text()).toBe(expected[locale]);
          expect(wrapper.find(`.call-record-icon svg.${icon}`).exists()).toBe(true);
          expect(toneOf(wrapper)).toBe(tone);
          expect(wrapper.find(".call-record-duration").exists()).toBe(outcome === "COMPLETED");
        }
      }
    },
  );

  it.each<[CallOutcome, string]>([
    ["COMPLETED", "Outgoing voice call"],
    ["MISSED", "Your call wasn't answered"],
    ["DECLINED", "Your call was declined"],
    ["CANCELLED", "You cancelled your call"],
  ])("words the caller's own %s call from their side", (outcome, expected) => {
    i18n.global.locale.value = "en";

    const wrapper = row(call(outcome), "ada", "GROUP");

    expect(wrapper.get(".system-message-text").text()).toBe(expected);
  });
});

describe("call.missed bell row", () => {
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    vi.resetAllMocks();
    document.body.innerHTML = "";
    setActivePinia(createPinia());
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
  });

  async function rowText(data: Record<string, unknown>): Promise<string> {
    const notification: Notification = {
      id: "n1",
      userId: "bora",
      type: "call.missed",
      title: "Stored title",
      body: "Stored body",
      data,
      readAt: null,
      createdAt: answeredAt,
    };
    inbox.list.mockImplementation(({ unread }: { unread: boolean }) =>
      Promise.resolve({
        data: unread ? [notification] : [],
        nextCursor: null,
        hasMore: false,
      }),
    );
    wrapper = mount(NotificationBell, {
      global: {
        plugins: [i18n, [VueQueryPlugin, { queryClient: new QueryClient() }]] as never,
      },
      attachTo: document.body,
    });
    await flushPromises();
    await wrapper.get("button.notification-trigger").trigger("click");
    await flushPromises();
    const body = new DOMWrapper(document.body);
    expect(body.text()).not.toContain("Stored body");
    return body.get(".notification-title").text();
  }

  const data = {
    callId: "c1",
    roomId: "r1",
    callerId: "ada",
    callerName: "Ada",
    callerEmail: "ada@example.com",
  };

  it.each([
    ["en", "Missed call from Ada"],
    ["tr", "Cevapsız arama: Ada"],
  ] as const)("names the caller in %s", async (locale, expected) => {
    i18n.global.locale.value = locale;

    expect(await rowText(data)).toBe(expected);
  });

  it.each([
    ["en", null, "Missed call from ada@example.com"],
    ["en", "", "Missed call from ada@example.com"],
    ["tr", null, "Cevapsız arama: ada@example.com"],
  ] as const)("uses the email in %s when the name is %j", async (locale, callerName, expected) => {
    i18n.global.locale.value = locale;

    expect(await rowText({ ...data, callerName })).toBe(expected);
  });

  it.each([
    ["en", "Missed call from Ada in Project Team"],
    ["tr", "Project Team grubunda cevapsız arama: Ada"],
  ] as const)("names the group in %s", async (locale, expected) => {
    i18n.global.locale.value = locale;

    expect(await rowText({ ...data, roomKind: "GROUP", roomName: "Project Team" })).toBe(expected);
  });

  it.each([
    ["no room kind", { roomName: "Project Team" }],
    ["a private room kind", { roomKind: "PRIVATE", roomName: null }],
    ["no group name", { roomKind: "GROUP", roomName: null }],
  ])("names only the caller with %s", async (_label, extra) => {
    i18n.global.locale.value = "en";

    expect(await rowText({ ...data, ...extra })).toBe("Missed call from Ada");
  });

  it.each([undefined, ""])("shows the stored title when the email is %j", async (callerEmail) => {
    i18n.global.locale.value = "en";

    expect(await rowText({ ...data, callerEmail })).toBe("Stored title");
  });
});
