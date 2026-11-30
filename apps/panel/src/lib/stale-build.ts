import { type RouteLocationNormalized, type Router } from "vue-router";

const ENTRY_SCRIPT = 'script[type="module"][src^="/assets/"]';

// Builds are compared before reloading: Vite uses the same event for a broken plugin script and
// an unreachable server, and a reload repairs neither.
export function recoverFromStaleBuild(router: Router): () => void {
  let pending: RouteLocationNormalized | undefined;
  let destination: string | undefined;
  let checking = false;

  // A cancelled navigation settles after its successor started, so it may only drop its own record.
  function settle(navigation: RouteLocationNormalized): void {
    if (pending === navigation) {
      pending = undefined;
    }
  }

  router.beforeEach((to) => {
    pending = to;
  });
  router.afterEach((to, _from, failure) => {
    settle(to);
    if (!failure) {
      destination = undefined;
    }
  });
  router.onError((_error, to) => settle(to));

  async function loadIfStale(): Promise<void> {
    if (await servesAnotherBuild().catch(() => false)) {
      // Kept, because another chunk of the same navigation can still fail before the page goes.
      loadAsFullPage(destination);
    } else {
      destination = undefined;
    }
    checking = false;
  }

  function onPreloadError(): void {
    // Read now: once this listener returns the import rejects and the router drops the navigation.
    if (pending) {
      destination = router.resolve(pending.fullPath).href;
    }
    if (!checking) {
      checking = true;
      void loadIfStale();
    }
  }

  window.addEventListener("vite:preloadError", onPreloadError);
  return () => window.removeEventListener("vite:preloadError", onPreloadError);
}

// A deploy changes the entry file name, since the entry refers to the other chunks by their hashes.
function entryScript(page: Document): string | null {
  return page.querySelector(ENTRY_SCRIPT)?.getAttribute("src") ?? null;
}

async function servesAnotherBuild(): Promise<boolean> {
  const running = entryScript(document);
  if (running === null) {
    return false;
  }
  const response = await fetch("/", { cache: "no-store" });
  if (response.status !== 200) {
    return false;
  }
  const served = entryScript(new DOMParser().parseFromString(await response.text(), "text/html"));
  return served !== null && served !== running;
}

function loadAsFullPage(destination: string | undefined): void {
  if (destination === undefined) {
    window.location.reload();
    return;
  }
  const next = new URL(destination, window.location.href);
  const samePage =
    next.pathname === window.location.pathname && next.search === window.location.search;
  window.location.assign(next.href);
  // Assigning an address that differs only by its fragment does not load the page.
  if (samePage && next.hash) {
    window.location.reload();
  }
}
