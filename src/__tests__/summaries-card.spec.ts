import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';

vi.mock('@/configuration', async () => {
  const { loadSampleConfiguration } = await import('./sample-configuration');

  return loadSampleConfiguration(() => vi.importActual('@/configuration'));
});

import EntitySummary from '@/components/EntitySummary.vue';
import type { EntityType } from '@/services/api';
import CollectionView from '@/views/CollectionView.vue';
import { mountView } from './view-harness';

const id = 'https://catalog.example.test/repository/AA1/sub';

const collection = (rootCollection: object | null) => ({
  id,
  name: 'Collection name',
  entityType: 'http://pcdm.org/models#Collection',
  memberOf: null,
  rootCollection,
  access: { metadata: true, content: true },
  counts: { collections: 0, objects: 0, subCollections: 0, files: 0 },
  communicationMode: ['Song'],
  mediaType: ['audio/x-wav'],
});

const summaryEntity = (overrides: Partial<EntityType> = {}): EntityType => ({
  id,
  name: 'Collection name',
  entityType: 'http://pcdm.org/models#Collection',
  memberOf: null,
  rootCollection: null,
  metadataLicenseId: '',
  contentLicenseId: '',
  access: { metadata: true, content: true },
  counts: { collections: 0, objects: 0, subCollections: 0, files: 0 },
  language: [],
  communicationMode: 'Song',
  mediaType: [],
  accessControl: 'Public',
  ...overrides,
});

const crate = {
  '@context': 'https://w3id.org/ro/crate/1.1/context',
  '@graph': [
    { '@id': 'ro-crate-metadata.json', '@type': 'CreativeWork', about: { '@id': id } },
    { '@id': id, '@type': 'RepositoryCollection', name: 'Collection name' },
  ],
};

const summaryFilters = async (rootCollection: object | null) => {
  const { wrapper } = await mountView(CollectionView, `/collection?id=${encodeURIComponent(id)}`, {
    api: { records: { [id]: collection(rootCollection) }, crates: { [id]: crate } },
  });

  return wrapper
    .findAll('a[href^="/search?f="]')
    .map((link) =>
      JSON.parse(
        decodeURIComponent(new URL(String(link.attributes('href')), 'http://localhost').searchParams.get('f') ?? ''),
      ),
    );
};

describe('collection summary links', () => {
  it('filter by the root collection ID', async () => {
    const filters = await summaryFilters({ id: 'https://catalog.example.test/repository/AA1', name: 'AA1 - Title' });

    expect(filters).toEqual([
      { rootCollection: ['https://catalog.example.test/repository/AA1'], communicationMode: ['Song'] },
      { rootCollection: ['https://catalog.example.test/repository/AA1'], encodingFormat: ['audio/x-wav'] },
    ]);
  });

  it('send no root collection filter on a top-level collection', async () => {
    const filters = await summaryFilters(null);

    expect(filters).toEqual([{ communicationMode: ['Song'] }, { encodingFormat: ['audio/x-wav'] }]);
  });
});

describe('entity summary placeholder images', () => {
  it.each([
    ['http://pcdm.org/models#Collection', 'fa-folder'],
    ['http://pcdm.org/models#Object', 'fa-box'],
    ['http://schema.org/Person', 'fa-user'],
    ['http://schema.org/MediaObject', 'fa-file-lines'],
    ['https://example.test/OtherType', 'fa-cube'],
  ])('uses %s type icon', async (entityType, expectedIcon) => {
    const entity = summaryEntity({ entityType });
    const Summary = defineComponent(() => () => h(EntitySummary, { entity }));
    const { wrapper } = await mountView(Summary, '/summary');
    const placeholderIcon = wrapper.find('[aria-hidden="true"] font-awesome-icon-stub');

    expect(placeholderIcon.attributes('icon')).toContain(expectedIcon);
  });

  it('uses the file preview URL for image files', async () => {
    const entity = summaryEntity({
      entityType: 'http://schema.org/MediaObject',
      mediaType: ['image/jpeg'],
      name: 'portrait.jpg',
    });
    const Summary = defineComponent(() => () => h(EntitySummary, { entity }));
    const { wrapper } = await mountView(Summary, '/summary', { api: {} });

    expect(wrapper.find('img').attributes('src')).toContain('/file/');
    expect(wrapper.find('[aria-hidden="true"] font-awesome-icon-stub').exists()).toBe(false);
  });

  it('uses an attached image file for a person when available', async () => {
    const person = summaryEntity({ entityType: 'http://schema.org/Person' });
    const photoId = `${id}/portrait`;
    const Summary = defineComponent(() => () => h(EntitySummary, { entity: person }));
    const { wrapper } = await mountView(Summary, '/summary', {
      api: {
        records: {
          [id]: person,
          [photoId]: {
            ...summaryEntity({ id: photoId, entityType: 'http://schema.org/MediaObject' }),
          },
        },
        crates: {
          [id]: {
            '@context': 'https://w3id.org/ro/crate/1.1/context',
            '@graph': [
              { '@id': 'ro-crate-metadata.json', '@type': 'CreativeWork', about: { '@id': id } },
              { '@id': id, '@type': 'Person', image: { '@id': 'portrait.jpg' } },
            ],
          },
          [photoId]: {
            '@context': 'https://w3id.org/ro/crate/1.1/context',
            '@graph': [
              { '@id': 'ro-crate-metadata.json', '@type': 'CreativeWork', about: { '@id': photoId } },
              { '@id': photoId, '@type': 'MediaObject', filename: 'portrait.jpg', display: true },
            ],
          },
        },
        files: [
          {
            id: photoId,
            filename: 'portrait.jpg',
            mediaType: 'image/jpeg',
            size: 1024,
            access: { content: true },
          },
        ],
      },
    });

    expect(wrapper.find('img').attributes('src')).toContain('/file/');
    expect(wrapper.find('[aria-hidden="true"] font-awesome-icon-stub').exists()).toBe(false);
  });
});

describe('entity summary metadata order', () => {
  it('shows type, name, author, creator and description, hides ID, and retains member of', async () => {
    const entity = summaryEntity({
      author: ['Author Name'],
      creator: ['Creator Name'],
      description: 'Entity description',
      memberOf: { id: 'https://catalog.example.test/repository/AA1', name: 'Parent collection' },
    });
    const Summary = defineComponent(() => () => h(EntitySummary, { entity }));
    const { wrapper } = await mountView(Summary, '/summary');
    const text = wrapper.text();

    expect(text.indexOf('COLLECTION')).toBeLessThan(text.indexOf('Collection name'));
    expect(text).not.toContain('Type:');
    expect(text).not.toContain(entity.entityType);
    expect(text.indexOf('Collection name')).toBeLessThan(text.indexOf('Author Name'));
    expect(text.indexOf('Author Name')).toBeLessThan(text.indexOf('Creator Name'));
    expect(text.indexOf('Creator Name')).toBeLessThan(text.indexOf('Entity description'));
    expect(text.indexOf('Entity description')).toBeLessThan(text.indexOf('Member of:'));
    expect(text).not.toContain(id);
    expect(text).toContain('Parent collection');
  });

  it('links View more to the same destination as the title', async () => {
    const entity = summaryEntity();
    const Summary = defineComponent(() => () => h(EntitySummary, { entity }));
    const { wrapper } = await mountView(Summary, '/summary');
    const titleLink = wrapper.findAll('a').find((link) => link.text().includes(entity.name));
    const viewMoreLink = wrapper.findAll('a').find((link) => link.text().includes('View more'));

    expect(viewMoreLink?.attributes('href')).toBe(titleLink?.attributes('href'));
  });
});
