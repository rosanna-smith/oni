<script setup lang="ts">
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useCapabilitiesStore } from '@/stores/capabilities';

const { t } = useI18n();
const capabilitiesStore = useCapabilitiesStore();
const emit = defineEmits(['updateSearchInput', 'doSearch', 'setSearchParams', 'resetSearch']);

const { searchInput } = defineProps<{
  searchInput: string;
  isMap: boolean;
}>();

// You can't bind to a prop
const localInput = ref(searchInput);

const updateSearchInput = (text: string) => {
  localInput.value = text;
  emit('updateSearchInput', text);
};

watch(
  () => searchInput,
  (newValue) => {
    localInput.value = newValue;
  },
  { immediate: true },
);
</script>

<template>
  <el-row :offset="1" :gutter="0" align="bottom" class="flex flex-wrap content-around">
    <el-col :xs="24" class="h-auto">
      <el-row justify="center" :gutter="0" align="middle">
        <label for="searchInput" class="h-14 w-full">
          <el-input v-model="localInput" @input="updateSearchInput" @keyup.enter="emit('doSearch')" type="text"
            class="px-2 h-full w-full" :placeholder="t('search.placeholder')" name="searchInput" id="searchInput"
            ref="searchInput">

            <template #append>
              <button v-if="searchInput" @click="updateSearchInput(''); emit('doSearch')"
                class="flex items-center justify-center pr-3 hover:text-red-600 mr-3 border-0 border-r-[1px] border-solid border-gray-300">
                <font-awesome-icon icon="fa-solid fa-xmark" />
              </button>

              <button @click="emit('doSearch')" class="flex items-center justify-center rounded-sm hover:text-red-600">
                <font-awesome-icon icon="fa-solid fa-magnifying-glass" size="2xl" />
              </button>
            </template>

          </el-input>
        </label>
      </el-row>

      <el-row v-if="!isMap || capabilitiesStore.hasAdvancedSearch" :justify="isMap ? 'end' : 'space-between'" :gutter="0" align="middle"
        class="pt-2 pr-2">
        <el-button v-if="!isMap" link @click="emit('resetSearch')">{{ t('search.resetSearch') }}</el-button>
        <el-button v-if="capabilitiesStore.hasAdvancedSearch" link
          @click="emit('setSearchParams', { advancedSearchEnabled: true })" class="cursor-pointer">
          {{ t('search.advanced') }}
        </el-button>
      </el-row>
    </el-col>
  </el-row>
</template>
