<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';
import TruncatedList from '@/components/TruncatedList.vue';
import AccessVerdict from '@/components/widgets/AccessVerdict.vue';
import CommunicationModeIcon from '@/components/widgets/CommunicationModeIcon.vue';
import MediaTypeIcons from '@/components/widgets/MediaTypeIcons.vue';
import {
  isFileVisibleByMetadata,
  resolveFileVisibilityConfig,
  resolvePreferredPhotoField,
} from '@/composables/fileVisibility';
import { ui } from '@/configuration';
import { getEntityTypeLabel, getEntityUrl } from '@/lib/tools';
import { segmentRows } from '@/segments';
import type { ApiService, EntityType } from '@/services/api';

const { t } = useI18n();
const { entity } = defineProps<{ entity: EntityType }>();
console.log('EntitySummary entity:', entity);
const api = inject<ApiService>('api');
if (!api) {
  throw new Error('API instance not provided');
}

// TODO: Rename this
const { searchDetails = [] } = ui.search || {};
const additionalSearchDetails = searchDetails.filter(({ field }) => field !== 'author' && field !== 'creator');
const fileVisibility = resolveFileVisibilityConfig(ui.presentation?.fileVisibilityField);
const preferredPhotoField = resolvePreferredPhotoField(ui.presentation?.preferredPhotoField);

const VISIBLE_SEGMENTS = 2;
const entityTypeIcons: Record<string, string> = {
  'http://pcdm.org/models#Collection': 'fa-folder',
  'http://pcdm.org/models#Object': 'fa-box',
  'http://schema.org/Person': 'fa-user',
  'http://schema.org/MediaObject': 'fa-file-lines',
};

const entityTypeIcon = computed(() => entityTypeIcons[entity.entityType] ?? 'fa-cube');
const previewImageUrl = ref<string>();
const entityTypeLabel = computed(() => {
  const parts = entity.entityType.split(/[/#]/).filter(Boolean);

  return (parts[parts.length - 1] || entity.entityType).toUpperCase();
});
const extractPaths = (value: unknown): string[] => {
  if (typeof value === 'string') {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap(extractPaths);
  }
  if (value && typeof value === 'object' && '@id' in value && typeof value['@id'] === 'string') {
    return [value['@id']];
  }
  return [];
};
const normalizedPath = (path: string) => path.replace(/^\.\//, '').split(/[?#]/)[0] || path;
const basename = (path: string) => normalizedPath(path).split('/').pop() ?? path;

const loadPreviewImage = async () => {
  previewImageUrl.value = undefined;

  try {
    if (entity.entityType === 'http://schema.org/MediaObject') {
      if (!entity.access.content || !entity.mediaType.some((type) => type.startsWith('image/'))) {
        return;
      }

      previewImageUrl.value = await api.getFileUrl(entity.id, entity.name, false);
      return;
    }

    if (entity.entityType !== 'http://schema.org/Person') {
      return;
    }

    if (!entity.access.metadata) {
      return;
    }

    const [personResult, filesResult] = await Promise.all([
      api.getEntityWithMetadata(entity.id),
      api.getFiles({ memberOf: entity.id, limit: 1000, offset: 0 }),
    ]);
    if ('error' in personResult || !personResult.metadata || 'error' in filesResult) {
      return;
    }

    const photos = filesResult.files.filter((file) => file.access.content && file.mediaType.startsWith('image/'));
    if (!photos.length) {
      return;
    }

    const metadataRecord = personResult.metadata as Record<string, unknown>;
    const preferredPaths = extractPaths(metadataRecord[preferredPhotoField]);
    const preferredPhoto = photos.find((file) =>
      preferredPaths.some(
        (path) => normalizedPath(path) === normalizedPath(file.filename) || basename(path) === basename(file.filename),
      ),
    );
    const candidates = preferredPhoto
      ? [preferredPhoto, ...photos.filter((file) => file.id !== preferredPhoto.id)]
      : photos;

    for (const photo of candidates) {
      if (fileVisibility.enabled) {
        const photoResult = await api.getEntityWithMetadata(photo.id);
        if (!('error' in photoResult) && photoResult.metadata) {
          const photoMetadata = photoResult.metadata as Record<string, unknown>;
          if (!isFileVisibleByMetadata(photoMetadata, fileVisibility)) {
            continue;
          }
        }
      }

      const url = await api.getFileUrl(photo.id, photo.filename, false);
      if (url) {
        previewImageUrl.value = url;
        return;
      }
    }
  } catch (error) {
    console.error('Failed to load entity preview image:', error);
  }
};

watch(() => [entity.id, entity.entityType], loadPreviewImage, { immediate: true });
const segments = computed(() => segmentRows(entity.id, entity.searchExtra?.segments ?? []));
const segmentsExpanded = ref(false);
const visibleSegments = computed(() =>
  segmentsExpanded.value ? segments.value : segments.value.slice(0, VISIBLE_SEGMENTS),
);
const hiddenSegmentCount = computed(() => segments.value.length - VISIBLE_SEGMENTS);
</script>

<template>
  <div><!-- Wrapping an empty div because of multiple roots with v-for-->
    <el-row>
      <el-col :xs="24" :sm="15" :md="15" :lg="17" :xl="19" :span="20">
        <div class="flex items-start gap-4">
          <div
            class="flex h-32 w-32 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-gray-100 text-gray-500 sm:h-40 sm:w-40"
            aria-hidden="true">
            <img
              v-if="previewImageUrl"
              :src="previewImageUrl"
              :alt="entity.name"
              class="h-full w-full rounded-md object-cover"
              @error="previewImageUrl = undefined"
            />
            <font-awesome-icon v-else :icon="['fa-solid', entityTypeIcon]" class="text-6xl sm:text-7xl" />
          </div>
          <div class="min-w-0 flex-1">
            <el-row :align="'middle'">
              <p class="font-normal text-gray-700">{{ entityTypeLabel }}</p>
            </el-row>
            <el-row :align="'middle'">
              <h5 class="text-2xl font-medium">
                <router-link :to="getEntityUrl(entity)"
                  class="text-blue-600 hover:text-blue-800 wrap-break-word">
                  {{ entity.name || entity.id }}
                </router-link>
              </h5>
            </el-row>

            <el-row align="middle" v-if="entity.author?.length">
              <p class="font-normal text-gray-700">
                {{ t('citation.author') }}&nbsp;
              </p>
              <TruncatedList :items="entity.author" />
            </el-row>
            <el-row align="middle" v-if="entity.creator?.length">
              <p class="font-normal text-gray-700">
                {{ t('metadata.creator') }}:&nbsp;
              </p>
              <TruncatedList :items="entity.creator" />
            </el-row>

            <el-row class="py-4 pr-4" v-if="entity.description">
              <p className="line-clamp-3">{{ entity.description }}</p>
            </el-row>


            <el-row align="middle" v-if="entity.memberOf">
              <p class="font-normal text-gray-700">
                {{ t('entity.memberOf') }}&nbsp;
              </p>
              <router-link class="text-sm m-2 text-gray-700 underline"
                :to="'/collection?id=' + encodeURIComponent(entity.memberOf.id)">
                {{ entity.memberOf.name || entity.memberOf.id }}
              </router-link>
            </el-row>

            <el-row
              v-if="entity.rootCollection && entity.rootCollection.id !== entity.memberOf?.id && entity.rootCollection.id !== entity.id"
              align="middle" class="pt-2">
              <p class="font-normal text-gray-700">
                {{ t('entity.in') }}&nbsp;
              </p>
              <router-link :to="'/collection?id=' + encodeURIComponent(entity.rootCollection.id)">
                <el-button>{{ entity.rootCollection.name || entity.rootCollection.id }}</el-button>
              </router-link>
            </el-row>

            <template v-for="special of additionalSearchDetails">
              <el-row v-if="entity[special.field as keyof EntityType]">
                <p class="font-normal text-gray-700">
                  {{ special.label }}:&nbsp;
                </p>
                <TruncatedList :items="entity[special.field as keyof EntityType] as string[]" />
              </el-row>
            </template>

            <el-row class="gap-2 flex">
              <span class="after:content-[','] last:after:content-none" v-if="entity.counts.collections">
                {{ t('entity.collections') }} {{ entity.counts.collections }}
              </span>
              <span class="after:content-[','] last:after:content-none" v-if="entity.counts.objects">
                {{ t('entity.objects') }} {{ entity.counts.objects }}
              </span>
              <span class="after:content-[','] last:after:content-none" v-if="entity.counts.files">
                {{ t('entity.files') }} {{ entity.counts.files }}
              </span>
            </el-row>

            <el-row align="middle" v-if="segments.length">
              <ul class="w-full min-w-0">
                <li v-for="(segment, index) of visibleSegments" :key="index" class="p-1">
                  <component :is="segment.url ? RouterLink : 'div'" v-bind="segment.url ? { to: segment.url } : {}"
                    class="flex items-center gap-2 min-w-0" :class="segment.url ? 'group' : ''">
                    <span v-if="segment.label"
                      class="inline-flex items-center gap-1 shrink-0 rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700"
                      :class="segment.url ? 'group-hover:bg-gray-200' : ''">
                      {{ segment.label }}
                      <template v-if="segment.tier">
                        <span>·</span>
                        <span class="max-w-[20ch] truncate" :title="segment.tier">{{ segment.tier }}</span>
                      </template>
                    </span>
                    <span v-if="segment.highlight" class="line-clamp-1 min-w-0"
                      :class="segment.url ? 'group-hover:underline' : ''" v-html="'...' + segment.highlight + '...'" />
                  </component>
                </li>
                <li v-if="!segmentsExpanded && hiddenSegmentCount > 0" class="p-1">
                  <el-button link type="primary" size="small" @click="segmentsExpanded = true">
                    {{ t('entity.moreMatches', { n: hiddenSegmentCount }) }}
                  </el-button>
                </li>
              </ul>
            </el-row>

            <el-row align="middle" v-else-if="entity.searchExtra?.highlight">
              <ul>
                <li v-for="hl of Object.values(entity.searchExtra.highlight || {}).flat()" v-html="'...' + hl + '...'" class="p-2">
                </li>
              </ul>
            </el-row>
            <el-row class="mt-4">
              <router-link :to="getEntityUrl(entity)"
                class="inline-flex items-center gap-2 text-blue-600 hover:text-blue-800">
                {{ t('entity.viewMore') }}
                <font-awesome-icon icon="fa-solid fa-arrow-right" aria-hidden="true" />
              </router-link>
            </el-row>
          </div>
        </div>
      </el-col>

      <el-col :xs="24" :sm="9" :md="9" :lg="7" :xl="5" :span="4" :offset="0">
        <AccessVerdict :entity="entity">
          <div class="-ml-2 mt-1 flex flex-wrap items-center text-[10px]">
            <CommunicationModeIcon v-for="communicationMode of entity.communicationMode" :communication-mode="communicationMode" />
            <MediaTypeIcons :mediaTypes="entity.mediaType" />
          </div>
        </AccessVerdict>
      </el-col>
    </el-row>
    <hr class="divide-y divide-gray-500" />
  </div>
</template>
