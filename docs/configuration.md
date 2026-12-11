# Configuration

This document describes every field accepted by `configuration.json`.
The schema is validated at runtime by Zod — see
[`src/configuration.ts`](../src/configuration.ts) for the canonical source of
truth. A working example lives at [`configuration.sample.json`](../configuration.sample.json)
at the repo root.

## Contents

- [Configuration](#configuration)
  - [Contents](#contents)
  - [Configuration Structure](#configuration-structure)
  - [UI Configuration](#ui-configuration)
    - [Branding and Identity](#branding-and-identity)
    - [Management](#management)
    - [Splash Screen](#splash-screen)
    - [Home Page](#home-page)
    - [Navigation](#navigation)
      - [Available Routes](#available-routes)
    - [Help and Information](#help-and-information)
    - [Terms, Privacy, and Footer](#terms-privacy-and-footer)
    - [Search Configuration](#search-configuration)
    - [Main Data Display](#main-data-display)
    - [Metadata Mapping](#metadata-mapping)
    - [Metadata Display Configuration](#metadata-display-configuration)
      - [Filter Mode](#filter-mode)
      - [Explicit Mode](#explicit-mode)
      - [File Metadata](#file-metadata)
    - [Member Sorting](#member-sorting)
    - [HTML Head Metadata](#html-head-metadata)
    - [Aggregations (Faceted Search)](#aggregations-faceted-search)
    - [Login Configuration](#login-configuration)
    - [Takedown Requests](#takedown-requests)
    - [Citation Help](#citation-help)
    - [Map Configuration](#map-configuration)
    - [Analytics (Optional)](#analytics-optional)
    - [Sentry Error Tracking (Optional)](#sentry-error-tracking-optional)
    - [Presentation (Optional)](#presentation-optional)
    - [Features (Optional)](#features-optional)
    - [Pagination (Optional)](#pagination-optional)
  - [API Configuration](#api-configuration)
  - [Environment Overrides](#environment-overrides)
  - [Validation](#validation)
  - [Example Complete Configuration](#example-complete-configuration)

## Configuration Structure

The configuration file has two main sections:

- **`ui`**: User interface settings, branding, navigation, search, metadata
  display, and features
- **`api`**: API endpoint configuration for the RO-Crate API.

## UI Configuration

### Branding and Identity

| Field             | Type    | Required | Description                                                                                                       |
| ----------------- | ------- | -------- | ----------------------------------------------------------------------------------------------------------------- |
| `ui.title`        | string  | Yes      | Full title of the portal displayed in headers and page titles                                                     |
| `ui.shortTitle`   | string  | No       | Abbreviated title for compact displays                                                                            |
| `ui.logoFilename` | string  | No       | Filename of the logo image in the public assets directory                                                         |
| `ui.logoLink`     | string  | No       | External URL for the logo. If set, Home becomes a separate menu item; otherwise the logo links to `ui.topNavHome` |
| `ui.showEllipsis` | boolean | No       | Whether to show ellipsis for truncated text                                                                       |
| `ui.navHeight`    | string  | No       | CSS height value for the navigation bar (e.g., "80px")                                                            |

### Management

| Field                   | Type   | Required | Description                                                                                        |
| ----------------------- | ------ | -------- | -------------------------------------------------------------------------------------------------- |
| `ui.management.editUrl` | string | No       | URL template for editing content. Use `{id}` placeholder which will be replaced with the entity ID |

**Example:**

```json
{
  "ui": {
    "title": "Oni Discovery Portal",
    "shortTitle": "Oni",
    "logoFilename": "logo.jpg",
    "logoLink": "https://example.org",
    "navHeight": "80px",
    "showEllipsis": true
  }
}
```

### Splash Screen

The splash screen appears when users first visit the portal, until they dismiss it. The footer
link always opens it, even when `enabled` is `false`.

| Field                 | Type    | Required | Description                                            |
| --------------------- | ------- | -------- | ------------------------------------------------------ |
| `ui.splash.text`      | string  | Yes      | Main text content for the splash screen                |
| `ui.splash.textClass` | string  | Yes      | CSS classes for styling the splash text                |
| `ui.splash.image`     | string  | Yes      | Background image filename for the splash screen        |
| `ui.splash.enabled`   | boolean | No       | Show the splash screen on first visit (default `true`) |
| `ui.splash.launcher`  | string  | Yes      | Text for the button that launches/dismisses the splash |

**Example:**

```json
{
  "ui": {
    "splash": {
      "text": "Welcome to our portal...",
      "textClass": "text-5xl text-[#F4EDE4] pb-10",
      "image": "splash-background-1.png",
      "enabled": true,
      "launcher": "Acknowledgement of Country"
    }
  }
}
```

### Home Page

A landing page at `/` with a hero, a quick search box and optional HTML. When `ui.home` is omitted or disabled, `/` redirects to the first `ui.topNavItems` route (or `/search`).

| Field                          | Type    | Required | Description                                                                              |
| ------------------------------ | ------- | -------- | ---------------------------------------------------------------------------------------- |
| `ui.home.enabled`              | boolean | No       | Whether to show the home page. Defaults to `true`                                        |
| `ui.home.hero.title`           | string  | Yes      | Hero heading                                                                             |
| `ui.home.hero.subtitle`        | string  | No       | Line under the heading                                                                   |
| `ui.home.hero.backgroundImage` | string  | No       | Background image filename in the assets directory                                        |
| `ui.home.hero.backgroundClass` | string  | No       | CSS classes for the hero background. Defaults to `bg-gray-100`                           |
| `ui.home.content`              | string  | No       | HTML shown below the hero and map preview                                                |
| `ui.home.map.enabled`          | boolean | Yes      | Show a map preview below the hero, linking to the map search                             |
| `ui.home.map.caption`          | string  | No       | Text under the map preview. Defaults to a translated "Explore the collection on the map" |

The map preview fits [`ui.mapConfig.boundingBox`](#map-configuration) and shows the whole catalogue's clusters, sized for the zoom it is shown at. It can't be panned or zoomed: the whole preview links to `/map`. It is shown only when the map search is available, so it is hidden when [`ui.features.disableMaps`](#features-optional) is set or the archive doesn't declare `search.geo.supported`.

**Example:**

```json
{
  "ui": {
    "home": {
      "enabled": true,
      "hero": {
        "title": "Welcome to the Discovery Portal",
        "subtitle": "Explore language data collections from across the Pacific and Australia"
      },
      "map": {
        "enabled": true,
        "caption": "See where our recordings come from"
      }
    }
  }
}
```

### Navigation

| Field                      | Type   | Required | Description                                        |
| -------------------------- | ------ | -------- | -------------------------------------------------- |
| `ui.topNavItems`           | array  | No       | Navigation menu items for the top navigation bar   |
| `ui.topNavItems[].route`   | string | Yes      | Route path or query string for the navigation item |
| `ui.topNavItems[].display` | string | Yes      | Display text for the navigation item               |
| `ui.topNavHome`            | string | No       | Custom home route override                         |

**Example:**

```json
{
  "ui": {
    "topNavItems": [
      {
        "route": "search",
        "display": "Search"
      },
      {
        "route": "list?entityType=https%3A%2F%2Fw3id.org%2Fldac%2Fprofile%23Collection",
        "display": "Collections"
      }
    ]
  }
}
```

#### Available Routes

The following routes are available for use in navigation items:

| Route        | Description                                                                               | Query Parameters                                         |
| ------------ | ----------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `search`     | Search results displayed in list format with filtering, sorting, and pagination           | Standard search parameters                               |
| `map`        | Geographic search results displayed on an interactive map with geohash grid visualisation | Standard search parameters                               |
| `list`       | Browse all entities with sorting and pagination                                           | `entityType` (optional) - Filter by RO-Crate profile URL |
| `collection` | Display detailed information about a collection entity                                    | `id` (required) - Collection identifier                  |
| `object`     | Display detailed information about an object entity                                       | `id` (required) - Object identifier                      |
| `entity`     | Display detailed information about a generic entity                                       | `id` (required) - Entity identifier                      |
| `person`     | Display detailed information about a person entity                                        | `id` (required) - Person identifier                      |
| `file`       | Display detailed information about a file                                                 | `id` (required) - File identifier                        |
| `about`      | Display application information and citation text                                         | None                                                     |
| `terms`      | Display terms and conditions                                                              | None                                                     |
| `privacy`    | Display privacy policy                                                                    | None                                                     |

**Common Navigation Patterns:**

1. **Search Page:**

   ```json
   { "route": "search", "display": "Search" }
   ```

2. **Browse Collections Only:**

   ```json
   {
     "route": "list?entityType=https%3A%2F%2Fw3id.org%2Fldac%2Fprofile%23Collection",
     "display": "Collections"
   }
   ```

3. **Browse Objects Only:**

   ```json
   {
     "route": "list?entityType=https%3A%2F%2Fw3id.org%2Fldac%2Fprofile%23Object",
     "display": "Items"
   }
   ```

4. **Browse Both Collections and Objects:**

   ```json
   {
     "route": "list?entityType=https%3A%2F%2Fw3id.org%2Fldac%2Fprofile%23Object,https%3A%2F%2Fw3id.org%2Fldac%2Fprofile%23Collection",
     "display": "Browse All"
   }
   ```

5. **Map View:**

   ```json
   { "route": "map", "display": "Map" }
   ```

6. **About Page:**

   ```json
   { "route": "about", "display": "About" }
   ```

**Note:** The `entityType` parameter values should be URL-encoded.

### Help and Information

| Field                      | Type   | Required | Description                                                  |
| -------------------------- | ------ | -------- | ------------------------------------------------------------ |
| `ui.help.aboutText`        | string | Yes      | About text displayed in the help section (supports markdown) |
| `ui.help.citationText`     | string | Yes      | Citation text for the portal                                 |
| `ui.subHelpLinks`          | array  | No       | Additional help links displayed in the help section          |
| `ui.subHelpLinks[].name`   | string | Yes      | Display name for the help link                               |
| `ui.subHelpLinks[].href`   | URL    | Yes      | URL for the help link                                        |
| `ui.subHelpLinks[].target` | string | Yes      | Link target (e.g., "_blank" for new tab)                     |

**Example:**

```json
{
  "ui": {
    "help": {
      "aboutText": "This portal provides access to language data...",
      "citationText": "CITE AS: Oni Platform..."
    },
    "subHelpLinks": [
      {
        "name": "User Guide",
        "href": "https://docs.example.com/guide",
        "target": "_blank"
      }
    ]
  }
}
```

### Terms, Privacy, and Footer

| Field                 | Type   | Required | Description                                            |
| --------------------- | ------ | -------- | ------------------------------------------------------ |
| `ui.terms.text`       | string | No       | Link text for terms of service                         |
| `ui.terms.href`       | string | No       | URL or path to terms of service                        |
| `ui.terms.title`      | string | No       | Title attribute for terms link                         |
| `ui.privacy`          | object | No       | Privacy notice configuration (same structure as terms) |
| `ui.footer.copyright` | string | Yes      | Copyright text for the footer                          |
| `ui.footer.link.href` | URL    | Yes      | URL for the footer link                                |
| `ui.footer.link.text` | string | Yes      | Display text for the footer link                       |

**Example:**

```json
{
  "ui": {
    "terms": {
      "text": "Terms of Service",
      "href": "/terms",
      "title": "Terms of Service"
    },
    "privacy": {
      "text": "Privacy Notice",
      "href": "/privacy",
      "title": "Privacy Notice"
    },
    "footer": {
      "copyright": "Example Organisation",
      "link": {
        "href": "https://example.com",
        "text": "Oni"
      }
    }
  }
}
```

### Search Configuration

Sort options aren't configured: they come from the API's `GET /capabilities`. The search page
offers `search.sorts` plus Relevance, and defaults to Relevance, descending. `/list` offers
`entities.sorts`, and defaults to `id`, ascending.

Advanced search, and the fields its field picker offers, come from `search.searchTypes` in the
archive's `GET /capabilities`. Advanced search is offered only when the archive declares it.

| Field                             | Type             | Required | Description                                                             |
| --------------------------------- | ---------------- | -------- | ----------------------------------------------------------------------- |
| `ui.search.searchDetails`         | array            | Yes      | Extra fields to show on each search result's summary                    |
| `ui.search.searchDetails[].field` | string           | Yes      | Field name from the data                                                |
| `ui.search.searchDetails[].label` | string           | Yes      | Display label for the field                                             |
| `ui.search.typeFilters`           | array            | No       | Quick type filter options; omitted or empty hides the selector          |
| `ui.search.typeFilters[].label`   | string           | Yes      | Option label                                                            |
| `ui.search.typeFilters[].field`   | string           | Yes      | String filter declared by the archive's `GET /capabilities`             |
| `ui.search.typeFilters[].values`  | array of strings | Yes      | Non-empty list of distinct exact filter values, matched as alternatives |

Selecting options immediately combines their values as alternatives, preserving other filters.
Multiple options can be selected only when they use the same field; options using another field are
disabled until the selection is cleared. Options for the same field must not share values.
**Show all** clears all fields used by the type selector. The selector shares state with the facet
panel and search URL. Unsupported options are disabled. Enumerate the actual MIME types supported
by the archive; wildcard MIME types are not expanded. Changing a selection also applies any pending
facet changes.

**Example:**

```json
{
  "ui": {
    "search": {
      "searchDetails": [{ "field": "Language", "label": "Language" }],
      "typeFilters": [
        { "label": "Collections", "field": "@type", "values": ["RepositoryCollection"] },
        { "label": "Images", "field": "encodingFormat", "values": ["image/jpeg", "image/png"] },
        { "label": "Videos", "field": "encodingFormat", "values": ["video/mp4"] },
        { "label": "PDFs", "field": "encodingFormat", "values": ["application/pdf"] }
      ]
    }
  }
}
```

### Main Data Display

| Field                    | Type  | Required | Description                                                       |
| ------------------------ | ----- | -------- | ----------------------------------------------------------------- |
| `ui.main.byteFields`     | array | No       | Fields that contain byte values (will be formatted as file sizes) |
| `ui.main.durationFields` | array | No       | Fields that contain duration values (will be formatted as time)   |
| `ui.main.expand`         | array | Yes      | Fields to automatically expand in the UI                          |
| `ui.main.paginatedMeta`  | array | No       | Fields to paginate in metadata display (default: [])              |

**Example:**

```json
{
  "ui": {
    "main": {
      "byteFields": ["size", "contentSize"],
      "durationFields": ["duration"],
      "expand": ["speaker", "author", "citation"],
      "paginatedMeta": ["inLanguage", "ldac:subjectLanguage"]
    }
  }
}
```

### Metadata Mapping

If `ui.metadataMapping.mappingFile` is provided, the portal will fetch the mapping file as an RO-Crate document to map metadata field names to display labels. The file must be either:

- an absolute URL, or
- a path relative to the app's public directory, such as `/mapping.json`

The mapping file should be a valid RO-Crate (containing an `@graph` array), and each mapping entity in that graph should provide an `@id` (or `rdfs:label`) plus a `name` field. If not used, the portal will fall back to using `ui.metadataMapping.textReplacements` for display name mapping. See [ro-crate-masp](https://github.com/Language-Research-Technology/ro-crate-masp) for more information about the RO-Crate mapping format. Text replacements allow you to customise how field names are displayed throughout the interface using regular expressions.

| Field                                 | Type   | Required | Description                                                                   |
| ------------------------------------- | ------ | -------- | ----------------------------------------------------------------------------- |
| `ui.metadataMapping.mappingFile`      | string | No       | Absolute URL or public path to the RO-Crate mapping file (default: undefined) |
| `ui.metadataMapping.textReplacements` | object | No       | Regular expression patterns mapped to replacement strings (default: {})       |

**Example:**

```json
{
  "ui": {
    "metadataMapping": {
      "mappingFile": "ro-crate-metadata.json",
      "textReplacements": {
        "^_": "",
        "^ldac:doi$": "DOI",
        "^ldac:isDeIdentified$": "Is De-Identified",
        "^citation$": "Related Works",
        "^ldac:": "",
        "^url$": "URL",
        "^@type$": "Type"
      }
    }
  }
}
```

**Note:** The patterns are applied using `startCase` while preserving specific text replacements. For example, `_memberOf` with pattern `^_: ""` becomes `Member Of`.

### Metadata Display Configuration

The metadata display for collections, objects, and files can be configured in two modes: `filter` or `explicit`.

#### Filter Mode

In filter mode, you specify which fields to display at the top and which to hide from the rest.

```json
{
  "ui": {
    "collection": {
      "meta": {
        "mode": "filter",
        "top": [{ "display": "Name", "name": "name" }, { "display": "Description", "name": "description" }],
        "hide": ["@type", "id", "license"]
      }
    }
  }
}
```

#### Explicit Mode

In explicit mode, you explicitly list all fields to show.

```json
{
  "ui": {
    "object": {
      "meta": {
        "mode": "explicit",
        "show": ["name", "description", "creator", "datePublished"]
      }
    }
  }
}
```

#### File Metadata

File metadata supports both `filter` and `explicit` modes, the same as collection and object metadata.

In `filter` mode, you can define `top` and `hide` fields. For backward compatibility, `mode` and `top` are optional for file metadata:

- If `mode` is omitted, it defaults to `filter`
- If `top` is omitted, it defaults to `[]`

**Filter mode example:**

```json
{
  "ui": {
    "file": {
      "meta": {
        "mode": "filter",
        "top": [{ "display": "Name", "name": "name" }, { "display": "Description", "name": "description" }],
        "hide": ["@type", "id", "_access"]
      }
    }
  }
}
```

**Backward-compatible filter example (legacy shape):**

```json
{
  "ui": {
    "file": {
      "meta": {
        "hide": ["@type", "id", "_access"]
      }
    }
  }
}
```

In `explicit` mode, only fields listed in `show` are displayed.

**Explicit mode example:**

```json
{
  "ui": {
    "file": {
      "meta": {
        "mode": "explicit",
        "show": ["name", "description", "encodingFormat", "contentSize"]
      }
    }
  }
}
```

### Member Sorting

| Field                      | Type   | Required | Description                                                                                  |
| -------------------------- | ------ | -------- | -------------------------------------------------------------------------------------------- |
| `ui.collection.memberSort` | string | No       | Sort for the members on a collection page (default: `name`)                                  |
| `ui.object.memberSort`     | string | No       | Sort for the other objects in the same collection, shown on an object page (default: `name`) |

Members are always in ascending order. If the API doesn't declare the sort in `entities.sorts`, they are
sorted by `id` instead.

### HTML Head Metadata

Configure Dublin Core metadata tags for SEO and discovery.

| Field                    | Type   | Required | Description                                  |
| ------------------------ | ------ | -------- | -------------------------------------------- |
| `ui.head.title`          | string | Yes      | Field name to use for page title             |
| `ui.head.meta`           | array  | Yes      | Dublin Core metadata mappings                |
| `ui.head.meta[].name`    | string | Yes      | Dublin Core metadata name (e.g., "DC.title") |
| `ui.head.meta[].content` | string | Yes      | Field name from data to use as content       |

**Example:**

```json
{
  "ui": {
    "head": {
      "title": "DC.publisher",
      "meta": [
        { "name": "DC.title", "content": "name" },
        { "name": "DC.description", "content": "description" },
        { "name": "DC.creator", "content": "creator" }
      ]
    }
  }
}
```

### Aggregations (Faceted Search)

Configure which fields can be used for faceted filtering in search results.

The whole `ui.aggregations` block is optional. When it is omitted, the portal
shows every facet the archive declares in `GET /capabilities` under
`search.facets`, in declaration order, using each facet's declared label
(falling back to a start-cased version of the field name, with
`ui.textReplacements` applied). An empty array deliberately shows no facets.
Configure aggregations only when you want to curate the facet list — rename,
reorder or drop facets, add help text, expand a facet by default, or use a
`date_histogram` facet.

| Field                       | Type    | Required | Description                                                                 |
| --------------------------- | ------- | -------- | --------------------------------------------------------------------------- |
| `ui.aggregations`           | array   | No       | Facet definitions; omit to show every facet declared by `GET /capabilities` |
| `ui.aggregations[].display` | string  | Yes      | Display name for the facet                                                  |
| `ui.aggregations[].name`    | string  | Yes      | Field name to aggregate on                                                  |
| `ui.aggregations[].help`    | string  | No       | Help text for the facet                                                     |
| `ui.aggregations[].active`  | boolean | No       | Whether the facet is expanded by default when first rendered.               |
| `ui.aggregations[].type`    | string  | No       | Aggregation type (e.g., "date_histogram" for hierarchical date facets)      |

**Facet Types:**

- **Standard facets** (default): Simple term aggregations displayed as a flat list in the API's order
  (highest count first), with selected values pinned at the top. When the API reports a facet in
  `incompleteFacets` and `GET /capabilities` declares `search.facetSize`, the facet offers "Show all
  values"; that, or typing in its filter box, fetches the facet's full list (up to
  `search.facetSize.max`) without changing the results or other facets
- **Date histogram facets** (`type: "date_histogram"`): Hierarchical date facets that:
  - Group dates by decades (e.g., 1990s, 2000s)
  - Allow drill-down to individual years within each decade
  - Auto-select all years when a decade is selected
  - Convert year selections to date ranges for API queries

**Example:**

```json
{
  "ui": {
    "aggregations": [
      {
        "display": "Licence",
        "name": "license"
      },
      {
        "display": "Language",
        "name": "inLanguage",
        "active": true,
        "help": "Filter by language of the content"
      },
      {
        "display": "Date",
        "name": "originatedOn",
        "type": "date_histogram",
        "help": "Filter by the year the content originated."
      }
    ]
  }
}
```

**Date Histogram Requirements:**

When using `type: "date_histogram"`:

- The API must return date buckets named by their four-digit UTC year (`"1965"`, `"0850"`), as RO-Crate API 0.5.0 does
- The field should contain date values in the backend
- Year buckets are automatically aggregated into decades on the client side
- Each selected year is sent to the API as an inclusive date range (e.g., `{ "gte": "2020-01-01", "lte": "2020-12-31" }`)

### Login Configuration

| Field                               | Type    | Required | Description                                                                                      |
| ----------------------------------- | ------- | -------- | ------------------------------------------------------------------------------------------------ |
| `ui.login.enabled`                  | boolean | Yes      | Whether login functionality is enabled; also adds a `/login` page that signs in and returns home |
| `ui.login.manageTermsAndConditions` | boolean | Yes      | Whether to manage terms and conditions acceptance                                                |

**Example:**

```json
{
  "ui": {
    "login": {
      "enabled": true,
      "manageTermsAndConditions": false
    }
  }
}
```

### Takedown Requests

Configure how users can request content to be taken down from the portal.

| Field         | Type   | Required | Description                                                                                                                       |
| ------------- | ------ | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `ui.takedown` | string | Yes      | URL or mailto link for takedown requests. Use `{url}` placeholder which will be replaced with the current page URL (URL-encoded). |

**URL Placeholder:**

The `{url}` placeholder is automatically replaced with the URL-encoded current page URL. This allows you to pre-fill forms or email bodies with the specific page being reported.

**Examples:**

1. **Google Form:**

   ```json
   {
     "ui": {
       "takedown": "https://docs.google.com/forms/d/e/1FAIpQLSc3wWGY.../viewform?usp=pp_url&entry.812577446={url}"
     }
   }
   ```

2. **Email (mailto):**

   ```json
   {
     "ui": {
       "takedown": "mailto:takedown@example.com?subject=Takedown Request&body=Page URL: {url}"
     }
   }
   ```

### Citation Help

| Field                   | Type   | Required | Description                               |
| ----------------------- | ------ | -------- | ----------------------------------------- |
| `ui.citeData.help.text` | string | Yes      | Help text for citing data (supports HTML) |

**Example:**

```json
{
  "ui": {
    "citeData": {
      "help": {
        "text": "See this <a href=\"https://example.com/cite\">help</a> page for citation details."
      }
    }
  }
}
```

### Map Configuration

Configure the geographical map display for spatial data.

`ui.mapConfig` and each of its fields are optional — when omitted, sensible defaults (covering Australia and the near Pacific) are applied. `boundingBox` sets both the initial map view and the default search area. Maps load tiles from OpenStreetMap and therefore require internet access; for offline deployments disable them with [`ui.features.disableMaps`](#features-optional). The map search is offered only when the archive declares `search.geo.supported` in `GET /capabilities`.

| Field                                     | Type   | Required | Description                                                |
| ----------------------------------------- | ------ | -------- | ---------------------------------------------------------- |
| `ui.mapConfig`                            | object | No       | Map display settings; defaults applied when omitted        |
| `ui.mapConfig.boundingBox`                | object | No       | Bounding box for the initial view and default search area  |
| `ui.mapConfig.boundingBox.topRight`       | object | Yes      | Top-right corner coordinates                               |
| `ui.mapConfig.boundingBox.topRight.lat`   | number | Yes      | Latitude                                                   |
| `ui.mapConfig.boundingBox.topRight.lng`   | number | Yes      | Longitude                                                  |
| `ui.mapConfig.boundingBox.bottomLeft`     | object | Yes      | Bottom-left corner coordinates                             |
| `ui.mapConfig.boundingBox.bottomLeft.lat` | number | Yes      | Latitude                                                   |
| `ui.mapConfig.boundingBox.bottomLeft.lng` | number | Yes      | Longitude                                                  |
| `ui.mapConfig.zoom`                       | number | No       | Default zoom level used to derive search geohash precision |

**Example:**

```json
{
  "ui": {
    "mapConfig": {
      "boundingBox": {
        "topRight": { "lat": -11.523088, "lng": 162.649886 },
        "bottomLeft": { "lat": -42.811522, "lng": 108.64901 }
      },
      "zoom": 8
    }
  }
}
```

### Analytics (Optional)

Configure Google Analytics tracking.

| Field                          | Type   | Required | Description                     |
| ------------------------------ | ------ | -------- | ------------------------------- |
| `ui.analytics.gaMeasurementId` | string | Yes      | Google Analytics measurement ID |

**Example:**

```json
{
  "ui": {
    "analytics": {
      "gaMeasurementId": "G-XXXXXXXXXX"
    }
  }
}
```

### Sentry Error Tracking (Optional)

Configure Sentry for error tracking and monitoring.

| Field                        | Type   | Required | Description                                          |
| ---------------------------- | ------ | -------- | ---------------------------------------------------- |
| `ui.sentry.dsn`              | URL    | Yes      | Sentry DSN (Data Source Name)                        |
| `ui.sentry.environment`      | string | No       | Environment name (e.g., "production", "development") |
| `ui.sentry.tracesSampleRate` | number | No       | Traces sample rate (0.0 to 1.0)                      |

**Example:**

```json
{
  "ui": {
    "sentry": {
      "dsn": "https://examplePublicKey@o0.ingest.sentry.io/0",
      "environment": "production",
      "tracesSampleRate": 0.1
    }
  }
}
```

### Presentation (Optional)

Configure display and rendering behavior for specific views.

| Field                                 | Type                          | Required | Description                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------- | ----------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui.presentation.errorPageImage`      | boolean \| string             | No       | Controls the image shown on the 404 page. Set `false` to hide it, `true` to use the default image, or provide a string URL/path to use a custom image.                                                                                                                                                                        |
| `ui.presentation.fileVisibilityField` | string \| string[] \| boolean | No       | Controls file preview visibility filtering. Set a string or string array to choose one or more metadata field names (for example, `"display"` or `["display", "photo"]`). Set `true` to use the default field (`"display"`). Set `false` to disable visibility filtering and always show files that are otherwise accessible. |
| `ui.presentation.preferredPhotoField` | string                        | No       | Metadata field name on Person entities used to select the preferred/main photo in PersonView. The field may contain a string path/ID, an object with `@id`, or arrays of those values. Default is `"image"`.                                                                                                                  |

**Example:**

```json
{
  "ui": {
    "presentation": {
      "errorPageImage": true,
      "fileVisibilityField": ["display", "photo"],
      "preferredPhotoField": "image"
    }
  }
}
```

### Features (Optional)

Enable or disable specific features.

| Field                          | Type    | Required | Description                                                                                                                                                                                                                                 |
| ------------------------------ | ------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui.features.hasZipDownload`   | boolean | No       | Whether to enable ZIP download functionality                                                                                                                                                                                                |
| `ui.features.hasAnnouncements` | boolean | No       | Whether to fetch and display site-wide announcements (e.g. downtime warnings) on app boot. Requires the backend to implement [`GET /announcements`](./api-extensions.md#get-announcements).                                                 |
| `ui.features.disableMaps`      | boolean | No       | Disable all map features (the `/map` route, the list/map view toggle, and embedded location maps). Use for offline deployments (e.g. local-network Raspberry Pis) where OpenStreetMap tiles cannot be reached. Maps are enabled by default. |

**Example:**

```json
{
  "ui": {
    "features": {
      "hasZipDownload": true,
      "hasAnnouncements": true,
      "disableMaps": false
    }
  }
}
```

**File visibility behavior:**

- The configured field is read from file metadata.
- If multiple fields are configured, each is checked.
- Hidden values are boolean `false` only.
- Any other value, or an absent field, leaves the file visible.
- If any configured field is `false`, the file is hidden.
- If `fileVisibilityField` is set to `false`, visibility filtering is disabled.
- If `fileVisibilityField` is set to `true`, the default field `"display"` is used.

**Preferred photo behavior:**

- The configured field is read from Person metadata.
- The first matching image reference is selected as the main photo.
- If no matching image is found, PersonView falls back to the first available visible image.

### Pagination (Optional)

Configure the page size options available across all paginated views (search results, list view, object view, collection members, downloads modal, and metadata fields). The first value in the array is used as the default page size.

| Field                     | Type     | Required | Description                                                                             |
| ------------------------- | -------- | -------- | --------------------------------------------------------------------------------------- |
| `ui.pagination.pageSizes` | number[] | No       | Available page size options. First value is the default. (default: `[10, 25, 50, 100]`) |

**Example:**

```json
{
  "ui": {
    "pagination": {
      "pageSizes": [10, 25, 50, 100]
    }
  }
}
```

**Note:** If the `pagination` section is omitted, the default page sizes `[10, 25, 50, 100]` are used automatically.

## API Configuration

`api.rocrate.endpoint` must serve [RO-Crate API](https://github.com/crate-works/ro-crate-api) 0.6.0 or later. Sorts, advanced search fields, map search and facet sizes come from its `GET /capabilities`.

| Field                         | Type    | Required | Description                                                                                                               |
| ----------------------------- | ------- | -------- | ------------------------------------------------------------------------------------------------------------------------- |
| `api.rocrate.endpoint`        | URL     | Yes      | Base URL of the RO-Crate API endpoint                                                                                     |
| `api.rocrate.usesRedirects`   | boolean | No       | Whether the API uses redirects                                                                                            |
| `api.rocrate.usesTokenCookie` | boolean | No       | Whether to send the signed-in user's access token to the API's file route in a cookie (see [Token cookie](#token-cookie)) |
| `api.rocrate.tokenCookieName` | string  | No       | Name of that cookie (default `oni_access_token`)                                                                          |
| `api.oidc.endpoint`           | URL     | No       | Base URL of the OIDC authentication endpoint                                                                              |
| `api.oidc.clientId`           | string  | No       | OIDC client ID for authentication                                                                                         |
| `api.oidc.scope`              | string  | No       | OIDC scope                                                                                                                |

**Example:**

```json
{
  "api": {
    "rocrate": {
      "endpoint": "https://catalog.example.com",
      "usesRedirects": false
    },
    "oidc": {
      "clientId": "your-client-id",
      "endpoint": "https://auth.example.com",
      "scope": "openid profile email"
    }
  }
}
```

### Token cookie

When the API streams files itself rather than redirecting to presigned URLs, downloads, media and
previews request file URLs directly, without the bearer header. Setting
`api.rocrate.usesTokenCookie` makes Oni keep the signed-in user's access token in a cookie, so the
browser sends it with those requests. The cookie is called `oni_access_token` unless
`api.rocrate.tokenCookieName` says otherwise; the API must read the same name.

```json
{
  "api": {
    "rocrate": {
      "endpoint": "https://catalog.example.com/api",
      "usesTokenCookie": true
    }
  }
}
```

- The cookie is host-only, `Secure` and `SameSite=Strict`, limited to `<endpoint path>/file/`, and
  expires with the token. Oni replaces it when the token renews and deletes it on sign-out.
- The API must accept the token from this cookie on its file route.
- The API must be on the same origin as Oni (scheme, host and port). If only the port differs, the
  cookie still goes with images, audio, video and downloads, but the text, EAF, PDF and CSV previews
  use `fetch`, which doesn't send it, and get 401.
- Browsers drop cookies over 4096 bytes, so an access token with many claims may not fit.
- The token must be a valid cookie value. JWTs are; an opaque token containing spaces, `;`, `,`,
  `"` or `\` is not.
- The cookie is `Secure`, so Oni must be served over HTTPS. Chrome and Firefox make an exception
  for `http://localhost`; other plain-HTTP origins get no cookie.
- Each tab writes the cookie when its own session changes, so after signing out in one tab, another
  tab that's still signed in writes it again when its token renews.
- The cookie isn't `HttpOnly`, because Oni sets it from JavaScript. The same token is already
  readable in `localStorage`.

Leave it unset (the default) when the API is on another host or hands out presigned URLs.

## Environment Overrides

Per-environment values can be set with environment variables instead of
being written into `configuration.json`, so one committed config works across
environments. Each set variable is deep-merged over the file before the app
loads it; unset or empty variables leave the file untouched, and any
sections they target are created if missing.

| Variable                 | Overrides                      |
| ------------------------ | ------------------------------ |
| `ONI_API_ENDPOINT`       | `api.rocrate.endpoint`         |
| `ONI_OIDC_ENDPOINT`      | `api.oidc.endpoint`            |
| `ONI_OIDC_CLIENT_ID`     | `api.oidc.clientId`            |
| `ONI_SENTRY_DSN`         | `ui.sentry.dsn`                |
| `ONI_SENTRY_ENVIRONMENT` | `ui.sentry.environment`        |
| `ONI_GA_MEASUREMENT_ID`  | `ui.analytics.gaMeasurementId` |

The mapping lives in [`docker/overrides.json`](../docker/overrides.json).

The Docker image applies them when the container starts (see
[deployment.md](deployment.md)); the dev server applies them from
the target's `.env.<target>` and any `.env.local` files. The merged result
must still pass validation — for example, setting `ONI_SENTRY_ENVIRONMENT`
without a DSN in either place fails.

## Validation

The configuration is validated using Zod schemas defined in `src/configuration.ts`. The validation includes:

- **Type checking**: All fields must match their specified types
- **URL validation**: URLs must be valid and properly formatted
- **Required fields**: All required fields must be present
- **Custom validations**:
  - Discriminated unions for `meta.mode` ensure correct field combinations

**Common validation errors:**

1. **Missing required field**: Ensure all required fields are present in your configuration
2. **Invalid URL**: Check that all URL fields contain valid, fully-qualified URLs
3. **Type mismatch**: Verify that boolean fields contain `true`/`false`, numbers contain numeric values, etc.

## Example Complete Configuration

See [`configuration.sample.json`](../configuration.sample.json) for a complete working example of the configuration file.
