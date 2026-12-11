import { useGtm } from '@gtm-support/vue-gtm';
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { type LocationQueryRaw, useRoute, useRouter } from 'vue-router';
import { RELEVANCE, type SortOrder, toRequestFilters, windowedLimit, yearFromFilterValue } from '@/capabilities';
import { useIsCurrentView } from '@/composables/current-view';
import { useRoutePagination } from '@/composables/route-pagination';
import { useRouteSort } from '@/composables/route-sort';
import { ui } from '@/configuration';
import { geohashPrecision } from '@/lib/geohash';
import { latestRequest } from '@/lib/latest-request';
import type { ApiService, EntityType, GetSearchResponse, SearchParams } from '@/services/api';
import { useCapabilitiesStore } from '@/stores/capabilities';

const { mapConfig } = ui;

export type Bucket = {
  name: string;
  count: number;
};

export type FacetValue = Bucket & { label: string };

export type HierarchicalBucket = {
  name: string;
  count: number;
  children: Bucket[];
};

export type FacetType = {
  display: string;
  order: number;
  name: string;
  active: boolean;
  help?: string;
  // The response cut the value list short and the full list can be fetched.
  incomplete: boolean;
  // The full list was fetched but is still cut short at this many values.
  cappedAt?: number;
} & ({ type: 'standard'; buckets: FacetValue[] } | { type: 'hierarchical'; buckets: HierarchicalBucket[] });

type Translate = (key: string) => string;

export const booleanText = (value: string, t: Translate) =>
  value === 'true' ? t('common.yes') : value === 'false' ? t('common.no') : undefined;

export const facetValueText = (t: Translate, name: string, label?: string) => label ?? booleanText(name, t) ?? name;

export type AdvancedSearchLine = {
  field: string;
  operation: string;
  operator: string;
  type: string;
  searchInput: string;
};

export type SetSearchParamsOptions = {
  zoomLevel?: number;
  boundingBox?: { topRight: { lat: number; lng: number }; bottomLeft: { lat: number; lng: number } };
  advancedSearchLines?: AdvancedSearchLine[];
  advancedSearchEnabled?: boolean;
};

export const ALL_FIELDS = 'all_fields';

export const blankAdvancedSearchLine: AdvancedSearchLine = {
  field: ALL_FIELDS,
  operation: 'AND',
  operator: 'AND',
  type: 'phrase',
  searchInput: '',
};

export const ordering: { value: SortOrder; label: string }[] = [
  { value: 'asc', label: 'Ascending' },
  { value: 'desc', label: 'Descending' },
];

// Blank lines are left out, so an all-blank search is "", which matches everything. The grammar
// has no binary NOT, so a NOT joining two lines is sent as AND NOT.
export const generateQueryString = (lines: AdvancedSearchLine[]) => {
  const filled = lines.filter(({ searchInput }) => searchInput.trim());

  return filled.reduce((query, { field, searchInput }, index) => {
    const term = field === ALL_FIELDS ? `(${searchInput})` : `${field}: (${searchInput})`;
    if (index === 0) {
      return term;
    }

    const operation = filled[index - 1]?.operation || 'AND';

    return `${query} ${operation === 'NOT' ? 'AND NOT' : operation} ${term}`;
  }, '');
};

export const useSearch = (searchType: 'list' | 'map') => {
  const router = useRouter();
  const route = useRoute();
  const gtm = useGtm();
  const { t } = useI18n();

  const api = inject<ApiService>('api');
  if (!api) {
    throw new Error('API instance not provided');
  }

  const isMap = searchType === 'map';

  const capabilitiesStore = useCapabilitiesStore();

  // Search state
  const searchInput = ref('');
  const advancedSearchLines = ref<AdvancedSearchLine[]>([{ ...blankAdvancedSearchLine }]);
  const advancedSearchRequested = ref(false);
  // An old ?a= link mustn't send an advanced query to an API that doesn't declare it. Until
  // capabilities loads the URL is trusted, as sorts do.
  const advancedSearchOffered = computed(
    () => capabilitiesStore.status !== 'loaded' || capabilitiesStore.hasAdvancedSearch,
  );
  const advancedSearchEnabled = computed(() => advancedSearchOffered.value && advancedSearchRequested.value);
  const filters = ref<Record<string, string[]>>({});

  const { currentPage, pageSize, pageQuery, updatePage, updatePageSize: navigateToPageSize } = useRoutePagination();
  // Undefined until the first results arrive.
  const totals = ref<number>();

  // Other
  const facets = ref<FacetType[]>();
  // The map's first search waits for the map to start up.
  const isLoading = ref(isMap);
  const filtersChanged = ref(false);
  const errorDialogText = ref<string | undefined>();
  const entities = ref<EntityType[]>([]);

  const more = ref(false);
  const filterButton = ref([]);
  const isBrowse = ref(false);

  // Relevance needs no declaration, so it's offered even when capabilities is pending or failed.
  const sortOptions = computed(() => [
    { value: RELEVANCE, label: t('search.relevance') },
    ...capabilitiesStore.searchSortOptions,
  ]);
  const { selectedSort, selectedOrder, sortQuery, sortResults, orderResults } = useRouteSort(RELEVANCE, sortOptions);

  // Map Stuff
  const zoomLevel = ref(mapConfig.zoom);
  const boundingBox = ref(mapConfig.boundingBox);
  const geohashGrid = ref<Record<string, number>>({});

  const clearFilter = async (f: string, filterKey: string) => {
    if (filters.value[filterKey]) {
      filters.value[filterKey].splice(filters.value[filterKey].indexOf(f), 1);

      if (filters.value[filterKey].length === 0) {
        delete filters.value[filterKey];
      }

      await syncStateToUrlAndNavigate();
    }
  };

  const syncStateFromUrl = () => {
    searchInput.value = route.query.q?.toString() || '';

    filters.value = {};

    if (route.query.f) {
      const filterQuery = JSON.parse(decodeURIComponent(route.query.f.toString())) as Record<string, string[]>;
      for (const [key, val] of Object.entries(filterQuery)) {
        const values = capabilitiesStore.dateFilters.has(key) ? val.flatMap((v) => yearFromFilterValue(v) ?? []) : val;
        filters.value[key] = values;
        if (filters.value[key].length === 0) {
          delete filters.value[key];
        }
      }
    }

    if (route.query.a && advancedSearchOffered.value) {
      // TODO: We should really use zod to validate
      advancedSearchLines.value = JSON.parse(decodeURIComponent(route.query.a.toString())) as AdvancedSearchLine[];
      advancedSearchRequested.value = true;
    }

    zoomLevel.value = route.query.z ? Number.parseInt(route.query.z.toString(), 10) : mapConfig.zoom;

    boundingBox.value = route.query.bb
      ? (JSON.parse(decodeURIComponent(route.query.bb.toString())) as typeof mapConfig.boundingBox)
      : mapConfig.boundingBox;
  };

  // The map has no pagination, so its URL carries none.
  const syncStateToUrlAndNavigate = async (page = 1) => {
    const query: LocationQueryRaw = { ...sortQuery(), ...(isMap ? {} : pageQuery(page)) };

    if (Object.keys(filters.value).length > 0) {
      query.f = encodeURIComponent(JSON.stringify(filters.value));
    }

    if (advancedSearchEnabled.value) {
      query.a = encodeURIComponent(JSON.stringify(advancedSearchLines.value));
    } else {
      query.q = searchInput.value ? searchInput.value.toString() : undefined;
    }

    if (isMap) {
      query.z = zoomLevel.value.toString();
      query.bb = encodeURIComponent(JSON.stringify(boundingBox.value));
    }

    const failure = await router.push({ path: isMap ? 'map' : 'search', query, replace: true });
    if (filtersChanged.value && isNavigationFailure(failure, NavigationFailureType.duplicated)) {
      await search();
    }
  };

  const setSearchParams = (options: SetSearchParamsOptions) => {
    if (options.zoomLevel) {
      zoomLevel.value = options.zoomLevel;
    }

    if (options.boundingBox) {
      boundingBox.value = options.boundingBox;
    }

    if (options.advancedSearchLines) {
      advancedSearchLines.value = options.advancedSearchLines;
      syncStateToUrlAndNavigate();
    }

    if ('advancedSearchEnabled' in options) {
      advancedSearchRequested.value = !!options.advancedSearchEnabled;
      if (advancedSearchRequested.value) {
        searchInput.value = '';
      } else {
        advancedSearchLines.value = [blankAdvancedSearchLine];
      }
    }
  };

  // The capability-dependent choices the last search was sent with.
  let lastSearchChoices: { sort: string; order: SortOrder; advanced: boolean; page: number } | undefined;

  const searches = latestRequest();
  onBeforeUnmount(searches.abort);

  const search = async () => {
    const signal = searches.start();

    filtersChanged.value = false;
    errorDialogText.value = undefined;

    isLoading.value = true;

    const query = advancedSearchEnabled.value
      ? generateQueryString(advancedSearchLines.value)
      : searchInput.value.toString();
    const offset = (currentPage.value - 1) * pageSize.value;
    lastSearchChoices = {
      sort: selectedSort.value,
      order: selectedOrder.value,
      advanced: advancedSearchEnabled.value,
      page: currentPage.value,
    };

    try {
      const params: SearchParams = {
        query,
        searchType: advancedSearchEnabled.value ? 'advanced' : 'basic',
        filters: toRequestFilters(filters.value, capabilitiesStore.dateFilters),
        limit: windowedLimit(offset, pageSize.value, capabilitiesStore.maxResultWindow),
        offset,
        sort: selectedSort.value,
        order: selectedOrder.value,
      };

      if (isMap) {
        params.geohashPrecision = geohashPrecision(zoomLevel.value);
        params.boundingBox = { ...boundingBox.value };
      }

      const results = await api.search(params, { signal });
      if (signal.aborted) {
        return;
      }

      if ('error' in results) {
        errorDialogText.value = results.error;

        return;
      }

      entities.value = [];
      totals.value = results.total;

      if (results.entities) {
        for (const entity of results.entities) {
          entities.value.push(entity);
        }

        more.value = true;
      } else {
        more.value = false;
      }

      if (results.facets) {
        rawFacets.value = results.facets;
        incompleteFacets.value = results.incompleteFacets ?? [];
        cappedFacets.value = {};
        failedFullFacets.clear();
        lastFacetSearchParams = params;
      }

      geohashGrid.value = results.geohashGrid;

      gtm?.trackEvent({
        event: '/search',
        category: 'search',
        label: 'search',
      });
    } catch (e) {
      if (!signal.aborted) {
        errorDialogText.value = (e as Error).message;
      }
    } finally {
      if (!signal.aborted) {
        isLoading.value = false;
      }
    }
  };

  const aggregateIntoDecades = (yearBuckets: Array<{ name: string; count: number }>): HierarchicalBucket[] => {
    const decadeMap = new Map<string, { count: number; years: Array<{ name: string; count: number }> }>();

    // A date bucket's name is its four-digit UTC year, kept as sent: the year-range filter needs all four digits.
    for (const bucket of yearBuckets) {
      if (!/^\d{4}$/.test(bucket.name)) {
        continue;
      }

      const year = Number.parseInt(bucket.name, 10);
      const decadeStart = Math.floor(year / 10) * 10;
      const decadeName = `${decadeStart}s`;

      const decade = decadeMap.get(decadeName);
      const yearBucket = { name: bucket.name, count: bucket.count };

      if (decade) {
        decade.count += bucket.count;
        decade.years.push(yearBucket);
      } else {
        decadeMap.set(decadeName, { count: bucket.count, years: [yearBucket] });
      }
    }

    const hierarchicalBuckets: HierarchicalBucket[] = [];

    for (const [decadeName, data] of decadeMap.entries()) {
      hierarchicalBuckets.push({
        name: decadeName,
        count: data.count,
        children: data.years.sort((a, b) => Number.parseInt(a.name, 10) - Number.parseInt(b.name, 10)),
      });
    }

    return hierarchicalBuckets;
  };

  // The facet panel derives from the last search response plus the facet
  // definitions, which can change after the response lands: when
  // ui.aggregations is not configured they come from GET /capabilities, which
  // loads in parallel with the first search. This watch is the only writer of
  // facets; populateFacets isn't a pure derivation because it preserves each
  // facet's expanded state across searches.
  const rawFacets = ref<GetSearchResponse['facets']>();
  const incompleteFacets = ref<string[]>([]);
  const loadingFacets = ref<string[]>([]);
  // Facets whose full list came back still cut short, by the size it was cut at.
  const cappedFacets = ref<Record<string, number>>({});
  // Facets whose full list failed to load, not fetched again until the next search.
  const failedFullFacets = new Set<string>();
  let lastFacetSearchParams: SearchParams | undefined;

  watch([rawFacets, () => capabilitiesStore.facetConfig], () => {
    if (rawFacets.value) {
      facets.value = populateFacets(rawFacets.value);
    }
  });

  const populateFacets = (newFacets: GetSearchResponse['facets']) => {
    const a: FacetType[] = [];
    const aggInfo = capabilitiesStore.facetConfig;

    for (const facet of Object.keys(newFacets)) {
      const order = aggInfo.findIndex((a) => a.name === facet);
      if (order < 0) {
        continue;
      }

      // biome-ignore lint/style/noNonNullAssertion: impossible for it to not exist
      const info = aggInfo[order]!;
      const display = info.display;
      const name = info.name;
      const help = info.help;
      const type = info.type;
      const hasSelectedValues = !!filters.value[facet] && filters.value[facet].length > 0;
      const existingFacet = facets.value?.find((f) => f.name === name);
      const active = Boolean(hasSelectedValues || existingFacet?.active || info.active);

      // biome-ignore lint/style/noNonNullAssertion: impossible for it to not exist
      const rawBuckets = newFacets[facet]!;

      const sharedFields = {
        display: display || facet,
        order,
        name,
        help,
        active,
        incomplete: !!capabilitiesStore.facetSize && incompleteFacets.value.includes(facet),
        cappedAt: cappedFacets.value[facet],
      };

      a.push(
        type === 'date_histogram'
          ? { ...sharedFields, type: 'hierarchical', buckets: aggregateIntoDecades(rawBuckets) }
          : {
              ...sharedFields,
              type: 'standard',
              buckets: rawBuckets.map(({ name, label, count }) => ({
                name,
                label: facetValueText(t, name, label),
                count,
              })),
            },
      );
    }

    return a.sort((a, b) => a.order - b.order);
  };

  // Replaces only this facet's values: results and the other facets stay as they are. An
  // automatic request (from the filter box) isn't retried after a failure; a click is.
  const loadFullFacet = async (name: string, automatic = false) => {
    const max = capabilitiesStore.facetSize?.max;
    const searchedWith = lastFacetSearchParams;
    if (
      !max ||
      !searchedWith ||
      !incompleteFacets.value.includes(name) ||
      loadingFacets.value.includes(name) ||
      (automatic && failedFullFacets.has(name))
    ) {
      return;
    }

    loadingFacets.value = [...loadingFacets.value, name];
    // The map's geohash grid isn't needed for a facet list; its bounding box still scopes it.
    const { geohashPrecision: _, ...params } = searchedWith;
    const isCurrent = () => searchedWith === lastFacetSearchParams;
    try {
      const results = await api.search({ ...params, limit: 0, facetSize: { [name]: max } });
      if ('error' in results) {
        throw new Error(results.error);
      }

      const values = results.facets?.[name];
      if (!values) {
        throw new Error('the response has no values for it');
      }

      if (rawFacets.value && isCurrent()) {
        rawFacets.value = { ...rawFacets.value, [name]: values };
        incompleteFacets.value = incompleteFacets.value.filter((f) => f !== name);
        if (results.incompleteFacets?.includes(name)) {
          cappedFacets.value = { ...cappedFacets.value, [name]: max };
        }
      }
    } catch (e) {
      if (isCurrent()) {
        failedFullFacets.add(name);
      }
      console.warn(`Could not load every value of the ${name} facet`, e);
    } finally {
      loadingFacets.value = loadingFacets.value.filter((f) => f !== name);
    }
  };

  const onInputChange = (value: string) => {
    searchInput.value = value;
  };

  const resetSearch = async () => {
    scrollToTop();

    searchInput.value = '';
    filters.value = {};

    advancedSearchLines.value = [blankAdvancedSearchLine];

    filterButton.value = [];
    isBrowse.value = false;
    filters.value = {};

    zoomLevel.value = mapConfig.zoom;
    boundingBox.value = mapConfig.boundingBox;

    await router.push({ path: isMap ? 'map' : 'search', query: isMap ? {} : pageQuery(1) });
  };

  const scrollToTop = () => {
    setTimeout(() => {
      window.scrollTo(0, 0);
      const scrollable = document.querySelectorAll('[data-scroll-to-top]');

      for (const el of scrollable) {
        if (el.scrollTop > 0) {
          el.scrollTo({ top: 0 });
        }
      }
    }, 100);
  };

  const updatePages = async (page: number) => {
    await (filtersChanged.value ? syncStateToUrlAndNavigate(page) : updatePage(page));
    scrollToTop();
  };

  const updatePageSize = async (size: number) => {
    await navigateToPageSize(size);
    scrollToTop();
  };

  const clearFilters = async () => {
    filters.value = {};
    await syncStateToUrlAndNavigate();
  };

  const updateFilter = (name: string, values: string[]) => {
    if (values.length === 0) {
      delete filters.value[name];
    } else {
      filters.value[name] = values;
    }

    filtersChanged.value = true;
  };

  const doWork = async () => {
    syncStateFromUrl();

    search();
  };

  const isCurrentView = useIsCurrentView();
  watch(
    () => route.query,
    async () => {
      if (!isCurrentView()) {
        return;
      }

      doWork();
    },
  );

  // A search sent while capabilities was pending trusted the URL's sort and ?a=; search again
  // if what capabilities allows differs from what was sent.
  watch(
    () => capabilitiesStore.status,
    (status) => {
      if (status === 'pending' || !lastSearchChoices || !isCurrentView()) {
        return;
      }

      const { sort, order, advanced, page } = lastSearchChoices;
      if (
        sort !== selectedSort.value ||
        order !== selectedOrder.value ||
        advanced !== advancedSearchEnabled.value ||
        page !== currentPage.value
      ) {
        search();
      }
    },
  );

  // The map drives its own first search from SearchMapView once the view has
  // been fitted (so the geohash precision matches the displayed zoom). Running
  // an extra search here would race that one and can clobber the results.
  if (!isMap) {
    onMounted(() => doWork());
  }

  syncStateFromUrl();

  return {
    advancedSearchEnabled,
    searchInput,
    advancedSearchLines,
    errorDialogText,
    sortOptions,
    facets,
    loadingFacets,
    geohashGrid,
    entities,
    filters,
    isLoading,
    totals,
    isMap,
    selectedOrder,
    selectedSort,
    pageSize,
    currentPage,

    onInputChange,
    updateRoutes: () => syncStateToUrlAndNavigate(),
    updateFilter,
    loadFullFacet,
    filtersChanged,
    clearFilter,
    clearFilters,
    resetSearch,
    sortResults,
    orderResults,
    updatePages,
    updatePageSize,
    setSearchParams,
  };
};
