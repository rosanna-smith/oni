import { createHead } from '@unhead/vue/client';
import { type DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import ElementPlus from 'element-plus';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, vi } from 'vitest';
import type { Component } from 'vue';
import { createMemoryHistory, createRouter, type RouteRecordRaw } from 'vue-router';

import { setupI18n } from '@/i18n';
import { ApiService, type FileType } from '@/services/api';
import { useAuthStore } from '@/stores/auth';
import { useCapabilitiesStore } from '@/stores/capabilities';
import { validPayload } from './fixtures/capabilities';
import { API_ENDPOINT } from './sample-configuration';

type Responder<T> = object | ((request: T) => object | Promise<object>);

type FakeApi = {
  records?: Record<string, object>;
  crates?: Record<string, object | 403>;
  files?: FileType[];
  capabilities?: object;
  search?: Responder<Record<string, unknown>>;
  entities?: Responder<URLSearchParams>;
  // A site's runtime locale overrides, served at /i18n/<locale>.json.
  locales?: Record<string, object>;
};

const respond = async <T>(responder: Responder<T>, request: T) =>
  typeof responder === 'function' ? responder(request) : responder;

// Rejects as fetch does once the request's signal aborts, even while the response is held back.
const abortable = <T>(response: Promise<T>, signal?: AbortSignal | null) =>
  new Promise<T>((resolve, reject) => {
    const abort = () => reject(new DOMException('The operation was aborted.', 'AbortError'));
    if (signal?.aborted) {
      abort();

      return;
    }
    signal?.addEventListener('abort', abort, { once: true });
    response.then(resolve, reject);
  });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

// Serves the arocapi routes the entity views touch; anything unknown is a 404.
export const fakeApi = ({
  records = {},
  crates = {},
  files = [],
  capabilities = validPayload,
  search = { total: 0, searchTime: 0, entities: [], facets: {}, geohashGrid: {} },
  entities = { total: 0, entities: [] },
  locales = {},
}: FakeApi = {}) =>
  vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const localeMatch = url.pathname.match(/^\/i18n\/(.+)\.json$/);
    if (localeMatch) {
      const overrides = locales[localeMatch[1] as string];

      return overrides ? json(overrides) : json({}, 404);
    }

    if (!url.href.startsWith(API_ENDPOINT)) {
      return json({}, 404);
    }

    const path = url.pathname;
    const metadataMatch = path.match(/^\/entity\/(.+)\/metadata$/);
    if (metadataMatch) {
      const crate = crates[decodeURIComponent(metadataMatch[1] as string)];
      if (crate === 403) {
        return json({ error: { code: 'FORBIDDEN', message: 'Forbidden' } }, 403);
      }

      return crate ? json(crate) : json({}, 404);
    }

    const entityMatch = path.match(/^\/entity\/(.+)$/);
    if (entityMatch) {
      const record = records[decodeURIComponent(entityMatch[1] as string)];

      return record ? json(record) : json({}, 404);
    }

    if (path === '/capabilities') {
      return json(capabilities);
    }

    if (path === '/entities') {
      return json(await respond(entities, url.searchParams));
    }

    if (path === '/files') {
      return json({ total: files.length, files });
    }

    if (path === '/search') {
      return json(await abortable(respond(search, JSON.parse(String(init?.body ?? '{}'))), init?.signal));
    }

    return json({}, 404);
  });

export type FetchMock = ReturnType<typeof fakeApi>;

export const requestedPaths = (fetchMock: FetchMock) =>
  fetchMock.mock.calls.map(([input]) => decodeURIComponent(new URL(String(input), 'http://localhost').pathname));

// The parsed JSON bodies Oni POSTed to an API path, in order.
export const requestBodies = (fetchMock: FetchMock, path: string) =>
  fetchMock.mock.calls
    .filter(([input]) => new URL(String(input), 'http://localhost').pathname === path)
    .map(([, init]) => JSON.parse(String(init?.body ?? 'null')));

export const lastRequestBody = (fetchMock: FetchMock, path: string) => requestBodies(fetchMock, path).slice(-1)[0];

// ?f= and ?a= hold URI-encoded JSON, encoded again as query values.
export const searchUrl = ({ f, a }: { f?: Record<string, string[]>; a?: object[] }) => {
  const query = new URLSearchParams();
  if (f) {
    query.set('f', encodeURIComponent(JSON.stringify(f)));
  }
  if (a) {
    query.set('a', encodeURIComponent(JSON.stringify(a)));
  }

  return `/search?${query}`;
};

export type Wrapper = VueWrapper | DOMWrapper<Element>;

export const findButton = (wrapper: Wrapper, text: string) =>
  wrapper.findAll('button').find((button) => button.text().startsWith(text));

export const clickButton = async (wrapper: Wrapper, text: string) => {
  await findButton(wrapper, text)?.trigger('click');
  await flushPromises();
};

// A facet's values as shown, without their counts.
export const facetLabels = (wrapper: Wrapper, facet: string) =>
  wrapper.findAll(`label[for^="${facet}_"]`).map((label) => label.text().replace(/\s*\d+$/, ''));

// An Element Plus select's options live in the teleported listbox its input controls.
export const selectOptions = (selectInput: Element | null | undefined) => {
  const listbox = document.getElementById(selectInput?.getAttribute('aria-controls') ?? '');

  return [...(listbox?.querySelectorAll<HTMLElement>('.el-select-dropdown__item') ?? [])];
};

// A select is found by its prefix text.
export const menuItems = (prefix: string) => {
  const select = [...document.querySelectorAll('.el-select')].find((el) =>
    el.querySelector('.el-select__prefix')?.textContent?.includes(prefix),
  );

  return selectOptions(select?.querySelector('input'));
};

export const pick = async (prefix: string, label: string) => {
  menuItems(prefix)
    .find((item) => item.textContent?.trim() === label)
    ?.click();
  await flushPromises();
};

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

type MountOptions = {
  // Served through a global fetch stub, restored after each test.
  api?: FakeApi;
  loggedIn?: boolean;
  // Loads GET /capabilities before mounting, as app.ts does at startup.
  capabilities?: boolean;
  routes?: RouteRecordRaw[];
  attachTo?: HTMLElement;
};

type Mounted = Awaited<ReturnType<typeof mountWith>>;

export async function mountView(
  view: Component,
  url: string,
  options: MountOptions & { api: FakeApi },
): Promise<Mounted & { fetchMock: FetchMock }>;
export async function mountView(view: Component, url: string, options?: MountOptions): Promise<Mounted>;
export async function mountView(view: Component, url: string, { api, ...options }: MountOptions = {}) {
  if (!api) {
    return mountWith(view, url, options);
  }

  const fetchMock = fakeApi(api);
  vi.stubGlobal('fetch', fetchMock);

  return { ...(await mountWith(view, url, options)), fetchMock };
}

const mountWith = async (
  view: Component,
  url: string,
  { loggedIn = false, capabilities = false, routes, attachTo }: Omit<MountOptions, 'api'>,
) => {
  const pinia = createPinia();
  setActivePinia(pinia);
  if (loggedIn) {
    const auth = useAuthStore();
    auth.isLoggedIn = true;
    auth.user = { email: 'user@example.test', name: 'Test User', accessToken: 'token' };
  }

  const router = createRouter({
    history: createMemoryHistory(),
    routes: routes ?? [
      { path: '/:view', component: view },
      { path: '/:pathMatch(.*)*', name: 'NotFound', component: { template: '<div />' } },
    ],
  });
  const api = new ApiService();
  if (capabilities) {
    await useCapabilitiesStore().init(api);
  }

  await router.push(url);

  const head = createHead();
  const i18n = await setupI18n('en');

  const wrapper = mount(view, {
    attachTo,
    global: {
      plugins: [pinia, router, head, i18n, ElementPlus],
      provide: { api },
      stubs: { 'font-awesome-icon': true },
    },
  });
  await flushPromises();
  await vi.dynamicImportSettled();
  await flushPromises();

  return { wrapper, head, router, i18n };
};

export const clusterCounts = (wrapper: Wrapper) =>
  wrapper
    .findAll('.leaflet-marker-icon .number')
    .map((marker) => marker.text())
    .sort();
