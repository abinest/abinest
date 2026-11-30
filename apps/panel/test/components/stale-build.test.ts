import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Component } from "vue";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import { recoverFromStaleBuild } from "@/lib/stale-build";

const RUNNING = "/assets/index-old.js";
const DEPLOYED = "/assets/index-new.js";
const page: Component = { render: () => null };

function entryTag(src: string): string {
  return `<script type="module" crossorigin src="${src}"></script>`;
}

function builtDocument(entry: string): string {
  return [
    "<!doctype html><html><head>",
    '<script src="/theme.js"></script>',
    entryTag(entry),
    '<link rel="stylesheet" crossorigin href="/assets/index-abc.css">',
    '</head><body><div id="app"></div></body></html>',
  ].join("");
}

// happy-dom's own controls; the DOM types do not know them.
const { happyDOM } = window as unknown as {
  happyDOM: {
    setURL(next: string): void;
    settings: { handleDisabledFileLoadingAsSuccess: boolean };
  };
};
// The documents here name build files that do not exist, and a browser would not load them from
// a parsed document either.
happyDOM.settings.handleDisabledFileLoadingAsSuccess = true;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function settled(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** Does what Vite's preload helper does when a chunk fails: announce, then rethrow. */
function failChunk(): never {
  const error = new Error("Failed to fetch dynamically imported module");
  const event = Object.assign(new Event("vite:preloadError", { cancelable: true }), {
    payload: error,
  });
  window.dispatchEvent(event);
  if (event.defaultPrevented) {
    throw new Error("the listener must leave the failure to the importer");
  }
  throw error;
}

function missingChunk(): Promise<Component> {
  return Promise.resolve().then(failChunk);
}

/** A failure outside any navigation, such as a plugin script or a library loaded on demand. */
async function failImport(): Promise<void> {
  await expect(missingChunk()).rejects.toThrow("dynamically imported module");
}

describe("recovery from a new panel build", () => {
  let fetchPage: ReturnType<typeof vi.fn<() => Promise<Response>>>;
  let assign: ReturnType<typeof vi.fn<(url: string | URL) => void>>;
  let reload: ReturnType<typeof vi.fn<() => void>>;
  let stop: () => void;
  let router: Router;
  let slowChunk: ReturnType<typeof deferred<Component>>;

  function serve(html: string, status = 200): void {
    fetchPage.mockImplementation(() => Promise.resolve(new Response(html, { status })));
  }

  beforeEach(async () => {
    happyDOM.setURL("https://app.example/projects");
    document.head.innerHTML = entryTag(RUNNING);
    fetchPage = vi.fn<() => Promise<Response>>();
    vi.stubGlobal("fetch", fetchPage);
    serve(builtDocument(DEPLOYED));
    assign = vi.fn<(url: string | URL) => void>();
    reload = vi.fn<() => void>();
    vi.spyOn(window.location, "assign").mockImplementation(assign);
    vi.spyOn(window.location, "reload").mockImplementation(reload);
    slowChunk = deferred<Component>();
    router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/", component: page },
        { path: "/projects", component: page },
        { path: "/time", component: missingChunk },
        { path: "/other", component: missingChunk },
        { path: "/slow", component: () => slowChunk.promise },
        { path: "/old-time", redirect: "/time" },
      ],
    });
    stop = recoverFromStaleBuild(router);
    await router.push("/projects");
  });

  afterEach(() => {
    stop();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe("when another build is served", () => {
    it("loads the destination of the navigation in progress", async () => {
      await expect(router.push("/time?week=2")).rejects.toThrow("dynamically imported module");
      await settled();

      expect(assign.mock.calls).toEqual([["https://app.example/time?week=2"]]);
      expect(reload).not.toHaveBeenCalled();
    });

    it("loads where a redirect led", async () => {
      await expect(router.push("/old-time")).rejects.toThrow();
      await settled();

      expect(assign.mock.calls).toEqual([["https://app.example/time"]]);
    });

    it("reloads the current address when no navigation is in progress", async () => {
      await failImport();
      await settled();

      expect(reload).toHaveBeenCalledTimes(1);
      expect(assign).not.toHaveBeenCalled();
    });

    it("loads a destination that differs from the page only by its fragment", async () => {
      happyDOM.setURL("https://app.example/time");

      await expect(router.push("/time#today")).rejects.toThrow();
      await settled();

      expect(assign.mock.calls).toEqual([["https://app.example/time#today"]]);
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it("keeps the destination of a navigation that replaced a cancelled one", async () => {
      const cancelled = router.push("/slow");
      await settled();
      const next = deferred<Component>();
      router.addRoute({ path: "/next", component: () => next.promise });
      const replacing = router.push("/next");
      await settled();

      slowChunk.resolve(page);
      await cancelled;
      next.promise.catch(() => undefined);
      try {
        failChunk();
      } catch (error) {
        next.reject(error);
      }
      await expect(replacing).rejects.toThrow();
      await settled();

      expect(assign.mock.calls).toEqual([["https://app.example/next"]]);
    });

    it("keeps the destination when a second chunk of that navigation fails late", async () => {
      await expect(router.push("/time")).rejects.toThrow();
      await settled();

      await failImport();
      await settled();

      expect(assign.mock.calls).toEqual([
        ["https://app.example/time"],
        ["https://app.example/time"],
      ]);
      expect(reload).not.toHaveBeenCalled();
    });

    it("forgets that destination once another navigation succeeds", async () => {
      await expect(router.push("/time")).rejects.toThrow();
      await settled();
      assign.mockClear();

      await router.push("/");
      await failImport();
      await settled();

      expect(assign).not.toHaveBeenCalled();
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it("reads the served document past every cache", async () => {
      await failImport();
      await settled();

      expect(fetchPage.mock.calls).toEqual([["/", { cache: "no-store" }]]);
    });
  });

  describe("when the page must stay", () => {
    async function expectNoLoad(): Promise<void> {
      await expect(router.push("/time")).rejects.toThrow();
      await settled();
      await failImport();
      await settled();

      expect(assign).not.toHaveBeenCalled();
      expect(reload).not.toHaveBeenCalled();
    }

    it("does nothing while the served build is the running one", async () => {
      serve(builtDocument(RUNNING));

      await expectNoLoad();
    });

    it("does nothing when the server cannot be reached", async () => {
      fetchPage.mockRejectedValue(new TypeError("Failed to fetch"));

      await expectNoLoad();
    });

    it.each([203, 404, 502, 503])("does nothing when the read answers %i", async (status) => {
      serve(builtDocument(DEPLOYED), status);

      await expectNoLoad();
    });

    it("does nothing when the served document has no entry script", async () => {
      serve("<!doctype html><html><body>maintenance</body></html>");

      await expectNoLoad();
    });

    it("does nothing when the running document has no entry script", async () => {
      document.head.innerHTML = '<script type="module" src="/src/main.ts"></script>';

      await expectNoLoad();
    });

    it("does not send a later failure to a destination it decided not to load", async () => {
      serve(builtDocument(RUNNING));
      await expect(router.push("/time")).rejects.toThrow();
      await settled();

      serve(builtDocument(DEPLOYED));
      await failImport();
      await settled();

      expect(assign).not.toHaveBeenCalled();
      expect(reload).toHaveBeenCalledTimes(1);
    });
  });

  describe("concurrent failures", () => {
    it("share one read and one load", async () => {
      const read = deferred<Response>();
      fetchPage.mockReturnValue(read.promise);

      await Promise.all([failImport(), failImport(), failImport()]);
      read.resolve(new Response(builtDocument(DEPLOYED)));
      await settled();

      expect(fetchPage).toHaveBeenCalledTimes(1);
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it("go to the destination of a navigation that fails during the read", async () => {
      const read = deferred<Response>();
      fetchPage.mockReturnValue(read.promise);

      await failImport();
      await expect(router.push("/other")).rejects.toThrow();
      read.resolve(new Response(builtDocument(DEPLOYED)));
      await settled();

      expect(fetchPage).toHaveBeenCalledTimes(1);
      expect(assign.mock.calls).toEqual([["https://app.example/other"]]);
      expect(reload).not.toHaveBeenCalled();
    });
  });

  it("checks again for a failure after an earlier check ended", async () => {
    serve(builtDocument(RUNNING));
    await failImport();
    await settled();

    serve(builtDocument(DEPLOYED));
    await failImport();
    await settled();

    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("stops listening when asked to", async () => {
    stop();

    await failImport();
    await settled();

    expect(fetchPage).not.toHaveBeenCalled();
  });
});
