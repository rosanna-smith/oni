import { describe, expect, it, vi } from 'vitest';

import { loadSampleConfiguration } from './sample-configuration';

const loadWithRocrate = (rocrate: Record<string, unknown>) => {
  vi.resetModules();

  return loadSampleConfiguration(
    () => import('@/configuration'),
    (sample) => {
      Object.assign(sample.api.rocrate, rocrate);
    },
  );
};

describe('api.rocrate token cookie settings', () => {
  it('leaves the token cookie off by default', async () => {
    const { api } = await loadWithRocrate({});

    expect(api.rocrate.usesTokenCookie).toBeFalsy();
  });

  it('names the cookie oni_access_token when no name is given', async () => {
    const { api } = await loadWithRocrate({ usesTokenCookie: true });

    expect(api.rocrate.tokenCookieName).toBe('oni_access_token');
  });

  it('accepts a custom cookie name', async () => {
    const { api } = await loadWithRocrate({ usesTokenCookie: true, tokenCookieName: 'catalog_token' });

    expect(api.rocrate.tokenCookieName).toBe('catalog_token');
  });

  it.each(['', 'oni token', 'oni;token', 'oni=token'])('rejects the cookie name %j', async (tokenCookieName) => {
    await expect(loadWithRocrate({ usesTokenCookie: true, tokenCookieName })).rejects.toThrow();
  });
});

describe('ui.search', () => {
  const loadWithSearch = (search: Record<string, unknown>) => {
    vi.resetModules();

    return loadSampleConfiguration(
      () => import('@/configuration'),
      (sample) => {
        Object.assign(sample.ui, { search: { searchDetails: [], ...search } });
      },
    );
  };

  it('accepts searchDetails alone', async () => {
    const { ui } = await loadWithSearch({ searchDetails: [{ field: 'Language', label: 'Language' }] });

    expect(ui.search).toEqual({ searchDetails: [{ field: 'Language', label: 'Language' }] });
  });

  it('accepts configured type filters with exact values', async () => {
    const typeFilters = [{ label: 'Images', field: 'mediaType', values: ['image/jpeg', 'image/png'] }];
    const { ui } = await loadWithSearch({ typeFilters });

    expect(ui.search?.typeFilters).toEqual(typeFilters);
  });

  it('rejects type filters without values', async () => {
    await expect(
      loadWithSearch({ typeFilters: [{ label: 'Images', field: 'mediaType', values: [] }] }),
    ).rejects.toThrow();
  });

  it('rejects duplicate values in a type filter', async () => {
    await expect(
      loadWithSearch({ typeFilters: [{ label: 'Images', field: 'mediaType', values: ['image/png', 'image/png'] }] }),
    ).rejects.toThrow();
  });

  it('rejects overlapping options for the same field', async () => {
    await expect(
      loadWithSearch({
        typeFilters: [
          { label: 'Images', field: 'mediaType', values: ['image/png', 'image/jpeg'] },
          { label: 'PNGs', field: 'mediaType', values: ['image/png'] },
        ],
      }),
    ).rejects.toThrow();
  });

  it('rejects sorting, now read from the API', async () => {
    await expect(loadWithSearch({ sorting: [{ value: 'relevance', label: 'Relevance' }] })).rejects.toThrow();
  });

  it('rejects default, now fixed per page', async () => {
    await expect(loadWithSearch({ default: { sorting: 'relevance', ordering: 'desc' } })).rejects.toThrow();
  });
});

describe('ui.searchFields', () => {
  it('is rejected, as advanced search fields come from the API', async () => {
    vi.resetModules();
    const load = loadSampleConfiguration(
      () => import('@/configuration'),
      (sample) => {
        Object.assign(sample.ui, { searchFields: { name: 'Name' } });
      },
    );

    await expect(load).rejects.toThrow();
  });
});

describe('ui.home.map', () => {
  const loadWithHomeMap = (map: unknown) => {
    vi.resetModules();

    return loadSampleConfiguration(
      () => import('@/configuration'),
      (sample) => {
        Object.assign(sample.ui.home ?? {}, { map });
      },
    );
  };

  it('is optional', async () => {
    const { ui } = await loadWithHomeMap(undefined);

    expect(ui.home?.map).toBeUndefined();
  });

  it('accepts enabled with a caption', async () => {
    const { ui } = await loadWithHomeMap({ enabled: true, caption: 'See where it comes from' });

    expect(ui.home?.map).toEqual({ enabled: true, caption: 'See where it comes from' });
  });

  it('rejects unknown keys', async () => {
    await expect(loadWithHomeMap({ enabled: true, zoom: 4 })).rejects.toThrow();
  });
});

describe('load failures', () => {
  it('names each invalid field', async () => {
    vi.resetModules();
    const load = loadSampleConfiguration(
      () => import('@/configuration'),
      (sample) => {
        Object.assign(sample.ui, { title: 42 });
      },
    );

    await expect(load).rejects.toMatchObject({
      name: 'ConfigurationError',
      message: expect.stringMatching(/configuration\.json is invalid:[\s\S]*at ui\.title/),
    });
  });

  it('reports a configuration.json that is not JSON', async () => {
    vi.resetModules();
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response('{ not json');
    try {
      await expect(import('@/configuration')).rejects.toMatchObject({
        name: 'ConfigurationError',
        message: expect.stringContaining('configuration.json is not valid JSON'),
      });
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('reports an HTTP failure', async () => {
    vi.resetModules();
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response('', { status: 404, statusText: 'Not Found' });
    try {
      await expect(import('@/configuration')).rejects.toMatchObject({
        name: 'ConfigurationError',
        message: expect.stringContaining('HTTP 404 Not Found'),
      });
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
