import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type RouteLocationNormalized, RouterView } from 'vue-router';

vi.mock('@/configuration', async () => {
  const { loadSampleConfiguration } = await import('./sample-configuration');

  return loadSampleConfiguration(() => vi.importActual('@/configuration'));
});

import SearchAdvanced from '@/components/SearchAdvanced.vue';
import SearchLayout from '@/components/SearchLayout.vue';
import { ui } from '@/configuration';
import { requireGeo } from '@/router/map-guard';
import { ApiService } from '@/services/api';
import { useCapabilitiesStore } from '@/stores/capabilities';
import ListView from '@/views/ListView.vue';
import SearchMapView from '@/views/SearchMapView.vue';
import SearchView from '@/views/SearchView.vue';
import { basicOnlyPayload, validPayload } from './fixtures/capabilities';
import {
  clickButton,
  findButton,
  lastRequestBody,
  mountView,
  requestBodies,
  searchUrl,
  selectOptions,
} from './view-harness';

const line = (field: string, searchInput: string, operation = 'AND') => ({
  field,
  operation,
  operator: 'AND',
  type: 'phrase',
  searchInput,
});

const mount = (view: typeof SearchView, url: string, capabilities: object = validPayload) =>
  mountView(view, url, { capabilities: true, attachTo: document.body, api: { capabilities } });

describe('advanced search', () => {
  it('lists the advanced fields the API declares, with their labels', async () => {
    const { wrapper } = await mount(SearchView, '/search');

    await findButton(wrapper, 'Advanced')?.trigger('click');
    const fieldPicker = wrapper.findComponent(SearchAdvanced).find('input[role="combobox"]');
    await fieldPicker.trigger('click');
    await flushPromises();

    const options = selectOptions(fieldPicker.element).map((o) => o.textContent?.trim());
    // The sample configuration has a metadata mapping file, so an unlabelled field keeps its name.
    expect(options).toEqual(['All Fields', 'Title', 'Description', 'text']);
  });

  it('hides the advanced search toggle when the API declares no advanced search', async () => {
    const { wrapper } = await mount(SearchView, '/search', basicOnlyPayload);

    expect(findButton(wrapper, 'Advanced')).toBeUndefined();
  });

  it('sends an empty advanced line as an empty query', async () => {
    const { fetchMock } = await mount(SearchView, searchUrl({ a: [line('all_fields', '')] }));

    expect(lastRequestBody(fetchMock, '/search')?.query).toBe('');
  });

  it('sends advanced lines in the query grammar, leaving out empty ones', async () => {
    const { fetchMock } = await mount(
      SearchView,
      searchUrl({ a: [line('name', 'West Alor', 'NOT'), line('all_fields', ''), line('all_fields', 'draft')] }),
    );

    expect(lastRequestBody(fetchMock, '/search')?.query).toBe('name: (West Alor) AND NOT (draft)');
  });

  it('joins lines with AND when a line has no operation, keeping the query built so far', async () => {
    const { fetchMock } = await mount(
      SearchView,
      searchUrl({ a: [line('name', 'West Alor'), line('all_fields', 'Bislama', ''), line('all_fields', 'draft')] }),
    );

    expect(lastRequestBody(fetchMock, '/search')?.query).toBe('name: (West Alor) AND (Bislama) AND (draft)');
  });

  it('trusts an advanced search link when capabilities failed', async () => {
    const { fetchMock } = await mount(SearchView, searchUrl({ a: [line('name', 'West Alor')] }), {});

    expect(lastRequestBody(fetchMock, '/search')).toMatchObject({ query: 'name: (West Alor)', searchType: 'advanced' });
  });

  it('searches again as basic when capabilities loads without advanced search', async () => {
    const { fetchMock } = await mountView(SearchView, searchUrl({ a: [line('name', 'West Alor')] }), {
      api: { capabilities: basicOnlyPayload },
    });
    expect(lastRequestBody(fetchMock, '/search')).toMatchObject({ searchType: 'advanced' });

    await useCapabilitiesStore().init(new ApiService());
    await flushPromises();

    expect(requestBodies(fetchMock, '/search')).toHaveLength(2);
    expect(lastRequestBody(fetchMock, '/search')).toMatchObject({ query: '', searchType: 'basic' });
  });

  it('ignores an advanced search link when the API declares no advanced search', async () => {
    const { wrapper, fetchMock } = await mount(
      SearchView,
      searchUrl({ a: [line('name', 'West Alor')] }),
      basicOnlyPayload,
    );

    expect(lastRequestBody(fetchMock, '/search')).toMatchObject({ query: '', searchType: 'basic' });
    expect(wrapper.findComponent(SearchAdvanced).isVisible()).toBe(false);
  });
});

describe('basic search', () => {
  it('sends an empty query to match everything', async () => {
    const { fetchMock } = await mount(SearchView, '/search');

    expect(lastRequestBody(fetchMock, '/search')).toMatchObject({ query: '', searchType: 'basic' });
  });
});

describe('configured type filters', () => {
  const originalSearch = ui.search;
  const options = [
    { label: 'Collections', field: '@type', values: ['RepositoryCollection'] },
    { label: 'Images', field: 'mediaType', values: ['image/jpeg', 'image/png'] },
    { label: 'PDFs', field: 'mediaType', values: ['application/pdf'] },
  ];
  const capabilities = {
    ...validPayload,
    search: { ...validPayload.search, filters: { ...validPayload.search.filters, '@type': { type: 'string' } } },
  };
  const configure = () => {
    ui.search = { searchDetails: [], typeFilters: options };
  };
  const typeCheckbox = (wrapper: VueWrapper, name: string) =>
    wrapper.get<HTMLInputElement>(`[aria-label="Filter by type"] input[value="${name}"]`);
  const setType = async (wrapper: VueWrapper, name: string, checked: boolean) => {
    await typeCheckbox(wrapper, name).setValue(checked);
    await flushPromises();
  };

  afterEach(() => {
    ui.search = originalSearch;
  });

  it('hides the selector without configured options', async () => {
    const { wrapper } = await mount(SearchView, '/search');

    expect(wrapper.find('[aria-label="Filter by type"]').exists()).toBe(false);
  });

  it('combines type filters on one field and clears them without changing other filters', async () => {
    configure();
    const { wrapper, fetchMock, router } = await mount(
      SearchView,
      searchUrl({ f: { inLanguage: ['English'] } }),
      capabilities,
    );

    await setType(wrapper, 'Images', true);
    expect(lastRequestBody(fetchMock, '/search')?.filters).toEqual({
      inLanguage: ['English'],
      mediaType: ['image/jpeg', 'image/png'],
    });
    expect(typeCheckbox(wrapper, 'Images').element.checked).toBe(true);
    expect(JSON.parse(decodeURIComponent(String(router.currentRoute.value.query.f)))).toEqual({
      inLanguage: ['English'],
      mediaType: ['image/jpeg', 'image/png'],
    });

    expect(typeCheckbox(wrapper, 'Collections').element.disabled).toBe(true);
    await setType(wrapper, 'PDFs', true);
    expect(lastRequestBody(fetchMock, '/search')?.filters).toEqual({
      inLanguage: ['English'],
      mediaType: ['image/jpeg', 'image/png', 'application/pdf'],
    });

    await setType(wrapper, 'Images', false);
    expect(lastRequestBody(fetchMock, '/search')?.filters).toEqual({
      inLanguage: ['English'],
      mediaType: ['application/pdf'],
    });

    await setType(wrapper, 'all-types', true);
    expect(lastRequestBody(fetchMock, '/search')?.filters).toEqual({ inLanguage: ['English'] });
    expect(typeCheckbox(wrapper, 'all-types').element.checked).toBe(true);
    expect(typeCheckbox(wrapper, 'Collections').element.disabled).toBe(false);
    await setType(wrapper, 'Collections', true);
    expect(lastRequestBody(fetchMock, '/search')?.filters).toEqual({
      inLanguage: ['English'],
      '@type': ['RepositoryCollection'],
    });
  });

  it('restores a selection from the search URL', async () => {
    configure();
    const { wrapper } = await mount(SearchView, searchUrl({ f: { mediaType: ['application/pdf'] } }), capabilities);

    expect(typeCheckbox(wrapper, 'PDFs').element.checked).toBe(true);
    expect(typeCheckbox(wrapper, 'all-types').element.checked).toBe(false);
  });

  it('keeps Show all checked when no type filter is selected', async () => {
    configure();
    const { wrapper } = await mount(SearchView, '/search', capabilities);

    await setType(wrapper, 'all-types', false);
    expect(typeCheckbox(wrapper, 'all-types').element.checked).toBe(true);
  });

  it('updates the selection when a type filter chip is removed', async () => {
    configure();
    const { wrapper, fetchMock } = await mount(
      SearchView,
      searchUrl({ f: { mediaType: ['application/pdf'] } }),
      capabilities,
    );

    await clickButton(wrapper, 'application/pdf');

    expect(lastRequestBody(fetchMock, '/search')?.filters).toEqual({});
    expect(typeCheckbox(wrapper, 'all-types').element.checked).toBe(true);
  });

  it('applies staged changes even when the selected type restores the current URL', async () => {
    configure();
    const { wrapper, fetchMock } = await mount(
      SearchView,
      searchUrl({ f: { mediaType: ['image/jpeg', 'image/png'] } }),
      capabilities,
    );
    wrapper.findComponent(SearchLayout).props('updateFilter')('mediaType', ['image/jpeg']);
    await flushPromises();
    const requestsBefore = requestBodies(fetchMock, '/search').length;

    expect(typeCheckbox(wrapper, 'Images').element.indeterminate).toBe(true);
    await setType(wrapper, 'Images', true);

    expect(requestBodies(fetchMock, '/search')).toHaveLength(requestsBefore + 1);
    expect(lastRequestBody(fetchMock, '/search')?.filters).toEqual({ mediaType: ['image/jpeg', 'image/png'] });
    expect(findButton(wrapper, 'Apply Filters')?.isVisible()).toBe(false);
  });

  it('disables unsupported fields and explains why', async () => {
    configure();
    const { wrapper } = await mount(SearchView, '/search');

    expect(typeCheckbox(wrapper, 'Collections').element.disabled).toBe(true);
    expect(wrapper.find('p[role="alert"]').text()).toContain('type filters are unavailable');
    expect(typeCheckbox(wrapper, 'Images').element.disabled).toBe(false);
  });
});

describe('map search', () => {
  it.each([
    ['search', SearchView, '/search'],
    ['list', ListView, '/list'],
  ])('is offered from the %s page when the API supports geo', async (_, view, url) => {
    const { wrapper } = await mount(view, url);

    expect(findButton(wrapper, 'Map View')).toBeDefined();
  });

  it.each([
    ['search', SearchView, '/search'],
    ['list', ListView, '/list'],
  ])('is not offered from the %s page when the API does not support geo', async (_, view, url) => {
    const { wrapper } = await mount(view, url, basicOnlyPayload);

    expect(findButton(wrapper, 'Map View')).toBeUndefined();
  });

  it.each([
    ['does not support geo', basicOnlyPayload],
    ['capabilities failed', {}],
  ])('sends a visit to the map page to the search page when the API %s', async (_, capabilities) => {
    const { wrapper, router } = await mountView(RouterView, '/map?q=alor', {
      capabilities: true,
      api: { capabilities },
      routes: [
        { path: '/map', component: SearchMapView, beforeEnter: requireGeo },
        { path: '/search', component: { render: () => null } },
      ],
    });

    expect(router.currentRoute.value.fullPath).toBe('/search?q=alor');
    expect(wrapper.findComponent(SearchMapView).exists()).toBe(false);
  });

  it('sends date filters as year ranges when searching a clicked map cell', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const { fetchMock } = await mountView(
      SearchMapView,
      searchUrl({ f: { createdAt: ['1990'] } }).replace('search', 'map'),
      {
        capabilities: true,
        attachTo: document.body,
        api: { search: { total: 3, searchTime: 0, entities: [], facets: {}, geohashGrid: { s0: 3 } } },
      },
    );

    document.querySelector('.leaflet-marker-icon')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await flushPromises();

    const cellSearch = lastRequestBody(fetchMock, '/search');
    expect(cellSearch).toMatchObject({ limit: 3 });
    expect(cellSearch?.filters).toEqual({ createdAt: [{ gte: '1990-01-01', lte: '1990-12-31' }] });
  });

  it('lets a visit to the map page through when capabilities takes too long to settle', async () => {
    vi.useFakeTimers();
    setActivePinia(createPinia());
    const to = { query: {} } as unknown as RouteLocationNormalized;
    const guard = requireGeo.call(undefined, to, to, () => {});

    await vi.advanceTimersByTimeAsync(5000);
    vi.useRealTimers();

    expect(await guard).toBe(true);
  });
});
