<script setup lang="ts">
import { CloseBold } from '@element-plus/icons-vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { pageableTotal, type SortOrder } from '@/capabilities';
import DateFacet from '@/components/DateFacet.vue';
import SearchAdvanced from '@/components/SearchAdvanced.vue';
import SearchBar from '@/components/SearchBar.vue';
import SearchFacet from '@/components/SearchFacet.vue';
import type { AdvancedSearchLine, FacetType, SetSearchParamsOptions } from '@/composables/search';
import { booleanText, facetValueText, ordering } from '@/composables/search';
import { ui } from '@/configuration';
import type { EntityType } from '@/services/api';
import { useCapabilitiesStore } from '@/stores/capabilities';

const { t } = useI18n();
const router = useRouter();
const route = useRoute();
const capabilitiesStore = useCapabilitiesStore();

const {
  searchInput,
  advancedSearchLines,
  filters,
  advancedSearchEnabled,
  sortOptions,
  entities,
  totals,
  isMap,
  selectedSort,
  selectedOrder,
  pageSize,
  currentPage,
  isLoading,
  errorDialogText,
  facets,
  loadingFacets,

  updateRoutes,
  onInputChange,
  updateFilter,
  loadFullFacet,
  filtersChanged,
  clearFilter,
  resetSearch,
  sortResults,
  orderResults,
  updatePages,
  updatePageSize,
  setSearchParams,
} = defineProps<{
  isLoading: boolean;
  advancedSearchLines: AdvancedSearchLine[];
  errorDialogText: string | undefined;
  searchInput: string;
  totals: number | undefined;
  isMap: boolean;
  facets: FacetType[] | undefined;
  loadingFacets: string[];
  entities: EntityType[];
  filters: Record<string, string[]>;
  filtersChanged: boolean;
  advancedSearchEnabled: boolean;
  sortOptions: { value: string; label: string }[];
  selectedSort: string;
  selectedOrder: SortOrder;
  pageSize: number;
  currentPage: number;
  updateRoutes: () => void;
  onInputChange: (value: string) => void;
  updateFilter: (name: string, selectedValues: string[]) => void;
  loadFullFacet: (name: string, automatic?: boolean) => void;
  clearFilter: (f: string, filterKey: string) => void;
  clearFilters: () => void;
  sortResults: (by: string) => void;
  orderResults: (by: SortOrder) => void;
  updatePages: (page: number) => void;
  updatePageSize: (size: number) => void;
  resetSearch: () => void;
  setSearchParams: (options: SetSearchParamsOptions) => void;
}>();

const hasResults = computed(() => totals !== undefined);
const pagedTotal = computed(() => pageableTotal(totals ?? 0, pageSize, capabilitiesStore.maxResultWindow));

// The map has no pagination, so paging isn't carried between the views.
const toggleView = () => {
  const { page: _page, size: _size, ...query } = route.query;

  return router.push({ path: isMap ? '/search' : '/map', query });
};

const clean = (value: string) => booleanText(value, t) ?? value.replace(/@|_|(\..*)/g, '');

const valueLabels = computed(
  () =>
    new Map(
      (facets ?? []).flatMap((facet) =>
        facet.type === 'standard' ? [[facet.name, new Map(facet.buckets.map(({ name, label }) => [name, label]))]] : [],
      ),
    ),
);

const filterValueLabel = (filterKey: string, value: string) =>
  valueLabels.value.get(filterKey)?.get(value) ?? facetValueText(t, value);

const typeFilters = ui.search?.typeFilters ?? [];
const typeFilterFields = [...new Set(typeFilters.map(({ field }) => field))];
type TypeFilter = (typeof typeFilters)[number];
const isTypeSelected = ({ field, values }: TypeFilter) => values.every((value) => filters[field]?.includes(value));
const isTypePartial = (option: TypeFilter) =>
  option.values.some((value) => filters[option.field]?.includes(value)) && !isTypeSelected(option);
const showAllTypes = computed(() => typeFilterFields.every((field) => !filters[field]?.length));
const typeFilterSupported = (field: string) => capabilitiesStore.capabilities?.search.filters[field]?.type === 'string';
const typeFilterBlocked = (option: TypeFilter) =>
  !isTypeSelected(option) && typeFilterFields.some((field) => field !== option.field && filters[field]?.length);
const typeFiltersUnavailable = computed(
  () => capabilitiesStore.status !== 'pending' && typeFilters.some(({ field }) => !typeFilterSupported(field)),
);
const typeFieldsRestricted = computed(() =>
  typeFilters.some((option) => typeFilterSupported(option.field) && typeFilterBlocked(option)),
);
const selectAllTypes = (event: Event) => {
  if (showAllTypes.value) {
    if (event.target instanceof HTMLInputElement) {
      event.target.checked = true;
    }
    return;
  }
  for (const field of typeFilterFields) {
    if (filters[field]?.length) {
      updateFilter(field, []);
    }
  }
  updateRoutes();
};
const toggleType = (option: TypeFilter) => {
  const current = filters[option.field] ?? [];
  const values = isTypeSelected(option)
    ? current.filter((value) => !option.values.includes(value))
    : [...new Set([...current, ...option.values])];
  updateFilter(option.field, values);
  updateRoutes();
};
</script>

<template>
  <h1 class="sr-only">{{ t(isMap ? 'common.map' : 'common.search') }}</h1>
  <el-row :gutter="0" :offset="0" style="" class="pb-4 pt-0">
    <el-col :span="24" :offset="0" class="bg-gray-100 px-3 py-4" data-scroll-to-top>
      <div class="mx-auto w-2/3">
        <h1 class="pb-2 border-0 border-b-2 border-solid border-red-700 text-2xl uppercase">
          {{ t('search.searchForMaterials') }}
        </h1>
        <div v-if="Object.keys(filters || {}).length > 0" v-show="!filtersChanged" class="py-2">
          <span class="my-1 mr-1">{{ t('search.filteringBy') }}</span>
          <el-button-group class="my-1 mr-2" v-for="(filter, filterKey) of filters" :key="filterKey">
            <el-button plain>{{ clean(filterKey) }}</el-button>
            <el-button v-if="filter && filter.length > 0" v-for="f of filter" :key="f" color="#626aef" plain
              @click="clearFilter(f, filterKey)" class="text-2xl">
              {{ filterValueLabel(filterKey, f) }}
              <el-icon class="el-icon--right">
                <CloseBold />
              </el-icon>
            </el-button>
          </el-button-group>
        </div>
      </div>
      <div v-show="!advancedSearchEnabled" class="mx-auto my-4 w-2/3">
        <SearchBar ref="searchBar" :searchInput="searchInput" :isMap="isMap" class="grow justify-items-center items-center m-4"
          @set-search-params="setSearchParams" @update-search-input="onInputChange" @do-search="updateRoutes"
          @reset-search="resetSearch" searchPath="search" />
      </div>
      <div v-show="advancedSearchEnabled" class="mx-auto my-4 w-2/3">
        <SearchAdvanced :advancedSearch="advancedSearchEnabled" :advancedSearchLines="advancedSearchLines"
          :setSearchParams="setSearchParams" />
      </div>
      <div v-if="typeFilters.length" class="mx-auto my-4 w-2/3">
        <div role="group" :aria-label="t('search.typeFilter')" class="flex flex-wrap justify-center gap-x-4 gap-y-2">
          <label class="inline-flex items-center gap-1 cursor-pointer">
            <input type="checkbox" value="all-types" :checked="showAllTypes" @change="selectAllTypes" />
            {{ t('search.showAll') }}
          </label>
          <label v-for="(option, index) in typeFilters" :key="index" class="inline-flex items-center gap-1">
            <input type="checkbox" :value="option.label" :checked="isTypeSelected(option)"
              :indeterminate="isTypePartial(option)"
              :disabled="!typeFilterSupported(option.field) || typeFilterBlocked(option)" @change="toggleType(option)" />
            {{ option.label }}
          </label>
        </div>
        <p v-if="typeFieldsRestricted" class="text-center text-sm text-gray-600">
          {{ t('search.typeFieldsRestricted') }}
        </p>
        <p v-if="typeFiltersUnavailable" role="alert" class="text-center text-sm text-red-700">
          {{ t('search.typeFiltersUnavailable') }}
        </p>
      </div>
    </el-col>

    <el-col :xs="24" :sm="9" :md="9" :lg="7" :xl="7" :offset="0"
      class="order-1 sm:order-2 h-full max-h-screen overflow-y-auto flex flex-col p-2" data-scroll-to-top>
      <div v-if="!isMap" class="w-full bg-white rounded-sm mt-4 mb-4 p-3">
        <el-select :model-value="selectedSort" @change="sortResults" class="my-1 w-full">
          <template #prefix>{{ t('search.sortBy') }}:</template>
          <el-option v-for="item in sortOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
        <el-select :model-value="selectedOrder" @change="orderResults" class="my-1 w-full">
          <template #prefix>{{ t('search.orderBy') }}</template>
          <el-option v-for="item in ordering" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </div>

      <div class="flex-1 w-full min-w-full bg-white mt-4 mb-4 border-b-2">
        <div class="py-3 px-2">
          <div class="">
            <h2 class="heading-section text-gray-600 font-semibold py-1 px-2">
              {{ t('search.filters') }}
            </h2>
          </div>
        </div>

        <div class="py-2 px-2">
          <el-button-group class="mr-1 mb-2" v-show="filtersChanged">
            <el-button type="warning" @click="updateRoutes()">
              {{ t('search.applyFilters') }}
            </el-button>
          </el-button-group>

          <span class="my-1 mr-1" v-show="!filtersChanged" v-if="Object.keys(filters || {}).length > 0">
            {{ t('search.filteringBy') }}
          </span>

          <el-button-group v-show="!filtersChanged" class="my-1 mr-2" v-for="(filter, filterKey) of filters"
            :key="filterKey">
            <el-button plain>{{ clean(filterKey) }}</el-button>
            <el-button v-if="filter && filter.length > 0" v-for="f of filter" :key="f" color="#626aef" plain
              @click="clearFilter(f, filterKey)">
              {{ filterValueLabel(filterKey, f) }}
              <el-icon class="el-icon--right">
                <CloseBold />
              </el-icon>
            </el-button>
          </el-button-group>

          <el-button-group v-show="Object.keys(filters || {}).length > 0" class="mr-1">
            <el-button @click="clearFilters()">{{ t('search.clearFilters') }}</el-button>
          </el-button-group>
        </div>
      </div>

      <div class="pt-2 transition-opacity" :class="{ 'opacity-50': isLoading && hasResults }" :aria-busy="isLoading"
        data-facets>
        <div v-if="isLoading && !hasResults" data-facets-placeholder>
          <el-skeleton v-for="n in 3" :key="n" :rows="2" animated
            class="bg-white rounded-sm p-4 mb-4 shadow-md border" />
        </div>
        <div class="flex w-full" v-for="facet of facets" :key="facet.name">
          <ul v-if="facet.buckets.length > 0"
            class="flex-1 w-full min-w-full bg-white rounded-sm p-2 mb-4 shadow-md border">
            <li @click="facet.active = !facet.active"
              class="hover:cursor-pointer py-3 flex md:flex md:grow flex-row justify-between space-x-1">
              <h3 class="heading-facet text-gray-600 py-1 px-2">
                {{ facet.display }}
                <el-tooltip v-if="facet.help" class="box-item" effect="light" trigger="hover" :content="facet.help"
                  placement="top">
                  <el-button link>
                    <font-awesome-icon icon="fa-solid fa-circle-info" />
                  </el-button>
                </el-tooltip>
              </h3>
              <span class="py-1 px-2">
                <font-awesome-icon v-if="facet.active" icon="fa fa-chevron-down" />
                <span v-else>
                  <span class="text-xs rounded-full w-32 h-32 text-white bg-purple-500 p-1">
                    {{ facet.buckets.length }}
                  </span>
                  &nbsp;
                  <font-awesome-icon icon="fa fa-chevron-right" />
                </span>
              </span>
            </li>

            <li v-if="facet.buckets.length <= 0" class="w-full min-w-full">&nbsp;</li>

            <DateFacet v-if="facet.type === 'hierarchical'" :buckets="facet.buckets" :facetName="facet.name"
              :ref="facet.name" v-show="facet.active" :initialSelectedFacetValues="filters[facet.name]"
              @is-active="facet.active = true" @updated="updateFilter" />
            <SearchFacet v-else :buckets="facet.buckets" :facetName="facet.name" :ref="facet.name" v-show="facet.active"
              :initialSelectedFacetValues="filters[facet.name]" :incomplete="facet.incomplete" :cappedAt="facet.cappedAt"
              :loadingAll="loadingFacets.includes(facet.name)" @is-active="facet.active = true" @updated="updateFilter"
              @show-all="loadFullFacet" />
          </ul>
        </div>
      </div>
    </el-col>

    <el-col :xs="24" :sm="15" :md="15" :lg="17" :xl="17" :offset="0"
      class="order-2 sm:order-1 p-2 px-3" data-scroll-to-top>

      <div v-if="errorDialogText" width="100%" center class="mt-4 mb-4">
        <el-alert :title="t('common.message')" type="warning" :closable="false">
          <p class="break-normal">{{ errorDialogText }}</p>
        </el-alert>
      </div>

      <div class="pr-0">
        <div class="top-20 z-10 bg-white pb-3">
          <el-row :align="'middle'" class="mt-4 pb-2 border-0 border-b-2 border-solid border-red-700">
            <el-col :xs="24" :sm="24" :md="18" :lg="18" :xl="16">
              <h2 id="total_results" class="mr-2 heading-section" v-if="hasResults">
                {{ t('search.total') }}
                <span>{{ totals }} {{ t('search.indexEntriesDescription') }}</span>
              </h2>
            </el-col>

            <el-col v-if="capabilitiesStore.mapAvailable" :xs="24" :sm="24" :md="6" :lg="6" :xl="6">
              <el-button size="large" @click="toggleView">
                <span>
                  <font-awesome-icon :icon="`fa-solid fa-${isMap ? 'map-location' : 'list'}`" />
                  &nbsp;
                  {{ t(`common.${isMap ? 'list' : 'map'}`) }} {{ t('common.view') }}
                  <el-tooltip
                    :content="t('search.viewToggleTooltip', { view: isMap ? t('common.list') : t('common.map') })"
                    placement="bottom-end" effect="light">
                    <font-awesome-icon icon="fa fa-circle-question" />
                  </el-tooltip>
                </span>
              </el-button>
            </el-col>
            <el-col v-if="isMap">
              <p class="text-sm">
                <font-awesome-icon icon="fa fa-triangle-exclamation" />
                {{ t('search.mapViewWarning') }}
              </p>
            </el-col>
          </el-row>
        </div>

        <el-row :span="24" class="pt-2 flex gap-4 pb-2" v-if="!isMap && advancedSearchEnabled">
          <el-button-group class="my-1">
            <el-button type="default" v-on:click="resetSearch">{{ t('search.resetSearch') }}</el-button>
          </el-button-group>
        </el-row>

        <div class="py-0 w-full pb-2" v-if="!isMap">
          <el-pagination class="items-center w-full" background layout="sizes, prev, pager, next" :total="pagedTotal"
            :page-sizes="ui.pagination.pageSizes" :page-size="pageSize" :currentPage="currentPage"
            @current-change="updatePages($event)" @size-change="updatePageSize($event)" />
        </div>

        <slot />

        <div v-loading="isLoading" v-if="!entities.length">
          <el-row class="pb-4 items-center">
            <p class="mb-2 text-lg tracking-tight">
              <span v-if="!isLoading">{{ t('search.noItemsFound') }}</span>
            </p>
          </el-row>
          <el-row>
            <p class="text-center">
              <el-button type="primary" v-on:click="resetSearch">{{ t('search.resetSearch') }}</el-button>
            </p>
          </el-row>
        </div>

        <div class="py-2 w-full" v-if="!isMap">
          <el-pagination class="items-center w-full" background layout="sizes, prev, pager, next" :total="pagedTotal"
            :page-sizes="ui.pagination.pageSizes" :page-size="pageSize" :currentPage="currentPage"
            @current-change="updatePages($event)" @size-change="updatePageSize($event)" />
        </div>
      </div>
    </el-col>
  </el-row>

  <el-row v-show="filtersChanged" class="bg-white rounded-sm m-4 p-4 px-8 shadow-md border" role="alert"
    style="bottom: 16px; z-index: 2044; position: fixed">
    <el-row class="p-2">
      <div class="w-full">
        <el-button-group class="self-center">
          <el-button @click="clearFilters()">{{ t('search.clearFilters') }}</el-button>
          <el-button type="warning" @click="updateRoutes()">{{ t('search.applyFilters') }}</el-button>
        </el-button-group>
      </div>
    </el-row>
  </el-row>

  <el-row></el-row>
</template>
