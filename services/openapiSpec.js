// services/openapiSpec.js
// Generates OpenAPI 3.0.3 specification for DiDE's OGC API - Features,
// PostGIS Vector Tiles (MVT), and Offline Field Sync endpoints.

function buildOpenApiSpec(baseUrl) {
  const cleanBase = String(baseUrl || '').replace(/\/+$/, '');
  return {
    openapi: '3.0.3',
    info: {
      title: 'DiDE — OGC API Features, PostGIS MVT & Offline Sync API',
      version: '1.0.0',
      description:
        'Standards-based geospatial REST API extending Digital Detectives of Environment (DiDE) with ' +
        'OGC API – Features (Part 1: Core), native PostGIS Mapbox Vector Tiles (ST_AsMVT), and ' +
        'idempotent Offline-First PWA field observation synchronization.',
      license: {
        name: 'GNU GPL v3.0',
        url: 'https://www.gnu.org/licenses/gpl-3.0.html',
      },
    },
    servers: [
      {
        url: cleanBase || '/',
        description: 'Current DiDE server instance',
      },
    ],
    tags: [
      { name: 'OGC API - Features', description: 'OGC 17-069r4 Part 1 Core endpoints (QGIS / GIS client compatible)' },
      { name: 'Vector Tiles (MVT)', description: 'Native PostGIS ST_AsMVT binary vector tiles & TileJSON 3.0' },
      { name: 'Offline Sync (PWA)', description: 'Idempotent batch synchronization for offline field data collection' },
      { name: 'Geofence Watch Zones', description: 'PostGIS ST_DWithin spatial watch zones, real-time alert checks & GeoRSS feeds' },
      { name: 'System', description: 'Health and telemetry endpoints' },
    ],
    paths: {
      '/api/ogc': {
        get: {
          tags: ['OGC API - Features'],
          summary: 'OGC API Landing Page',
          description: 'Entry point for OGC API – Features clients such as QGIS.',
          responses: {
            200: { description: 'Landing page with hypermedia links' },
          },
        },
      },
      '/api/ogc/conformance': {
        get: {
          tags: ['OGC API - Features'],
          summary: 'Conformance Declaration',
          description: 'Lists OGC API – Features conformance classes implemented by DiDE.',
          responses: {
            200: { description: 'Array of conformance URIs' },
          },
        },
      },
      '/api/ogc/api': {
        get: {
          tags: ['OGC API - Features'],
          summary: 'OpenAPI 3.0 Definition',
          responses: {
            200: { description: 'OpenAPI 3.0.3 JSON document' },
          },
        },
      },
      '/api/ogc/collections': {
        get: {
          tags: ['OGC API - Features'],
          summary: 'List Geospatial Feature Collections',
          description: 'Returns public DiDE event collection and registered PostGIS spatial layers with real PostGIS extents.',
          responses: {
            200: { description: 'Collection metadata list' },
          },
        },
      },
      '/api/ogc/collections/{collectionId}': {
        get: {
          tags: ['OGC API - Features'],
          summary: 'Describe a Feature Collection',
          parameters: [
            {
              name: 'collectionId',
              in: 'path',
              required: true,
              schema: { type: 'string', example: 'events' },
            },
          ],
          responses: {
            200: { description: 'Collection metadata' },
            404: { description: 'Collection not found' },
          },
        },
      },
      '/api/ogc/collections/{collectionId}/items': {
        get: {
          tags: ['OGC API - Features'],
          summary: 'Query GeoJSON Features with bbox, datetime, and pagination',
          parameters: [
            {
              name: 'collectionId',
              in: 'path',
              required: true,
              schema: { type: 'string', example: 'events' },
            },
            {
              name: 'bbox',
              in: 'query',
              description: 'Bounding box in WGS84: minLon,minLat,maxLon,maxLat',
              schema: { type: 'string', example: '32.70,39.85,32.76,39.90' },
            },
            {
              name: 'datetime',
              in: 'query',
              description: 'RFC 3339 instant or interval (start/end, ../end, start/..)',
              schema: { type: 'string', example: '2026-01-01T00:00:00Z/2027-12-31T23:59:59Z' },
            },
            {
              name: 'event_type',
              in: 'query',
              description: 'Filter events collection by event_type_id or event_type_name',
              schema: { type: 'string' },
            },
            {
              name: 'limit',
              in: 'query',
              description: 'Maximum number of features to return (1–1000)',
              schema: { type: 'integer', default: 100, minimum: 1, maximum: 1000 },
            },
            {
              name: 'offset',
              in: 'query',
              description: 'Pagination offset',
              schema: { type: 'integer', default: 0, minimum: 0 },
            },
          ],
          responses: {
            200: { description: 'GeoJSON FeatureCollection (application/geo+json)' },
            304: { description: 'Not Modified (ETag match)' },
            400: { description: 'Invalid bbox, datetime, or pagination parameter' },
            404: { description: 'Collection not found' },
          },
        },
      },
      '/api/ogc/collections/{collectionId}/items/{featureId}': {
        get: {
          tags: ['OGC API - Features'],
          summary: 'Retrieve a Single Feature by ID',
          parameters: [
            { name: 'collectionId', in: 'path', required: true, schema: { type: 'string', example: 'events' } },
            { name: 'featureId', in: 'path', required: true, schema: { type: 'string', example: '1' } },
          ],
          responses: {
            200: { description: 'Single GeoJSON Feature' },
            404: { description: 'Feature or collection not found' },
          },
        },
      },
      '/api/tiles/events/tilejson.json': {
        get: {
          tags: ['Vector Tiles (MVT)'],
          summary: 'TileJSON 3.0.0 Metadata for Events Vector Tiles',
          responses: { 200: { description: 'TileJSON manifest' } },
        },
      },
      '/api/tiles/events/{z}/{x}/{y}.mvt': {
        get: {
          tags: ['Vector Tiles (MVT)'],
          summary: 'Serve PostGIS Mapbox Vector Tile (MVT) for Public Events',
          parameters: [
            { name: 'z', in: 'path', required: true, schema: { type: 'integer', minimum: 0, maximum: 22, example: 12 } },
            { name: 'x', in: 'path', required: true, schema: { type: 'integer', minimum: 0, example: 2420 } },
            { name: 'y', in: 'path', required: true, schema: { type: 'integer', minimum: 0, example: 1551 } },
            { name: 'event_type', in: 'query', schema: { type: 'integer' } },
          ],
          responses: {
            200: { description: 'Binary Mapbox Vector Tile (application/vnd.mapbox-vector-tile)' },
            204: { description: 'Empty tile (no features in tile extent)' },
            304: { description: 'Not Modified (ETag match)' },
            400: { description: 'Invalid tile coordinates' },
          },
        },
      },
      '/api/tiles/layer/{table}/{z}/{x}/{y}.mvt': {
        get: {
          tags: ['Vector Tiles (MVT)'],
          summary: 'Serve PostGIS MVT for a Public Existing Vector Layer',
          parameters: [
            { name: 'table', in: 'path', required: true, schema: { type: 'string', example: 'buildings' } },
            { name: 'z', in: 'path', required: true, schema: { type: 'integer', minimum: 0, maximum: 22 } },
            { name: 'x', in: 'path', required: true, schema: { type: 'integer', minimum: 0 } },
            { name: 'y', in: 'path', required: true, schema: { type: 'integer', minimum: 0 } },
          ],
          responses: {
            200: { description: 'Binary Mapbox Vector Tile' },
            204: { description: 'Empty tile' },
            400: { description: 'Invalid table or tile coordinates' },
          },
        },
      },
      '/api/tiles/cache/stats': {
        get: {
          tags: ['Vector Tiles (MVT)'],
          summary: 'Inspect MVT Cache Hit Rate and Performance Metrics',
          responses: { 200: { description: 'Cache telemetry JSON' } },
        },
      },
      '/api/offline/sync': {
        post: {
          tags: ['Offline Sync (PWA)'],
          summary: 'Batch Synchronize Offline-Collected Field Observations',
          description:
            'Requires authenticated DiDE session cookie. Deduplicates queued field observations using client_uuid so retries never create duplicate records.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['observations'],
                  properties: {
                    observations: {
                      type: 'array',
                      items: {
                        type: 'object',
                        required: ['client_uuid', 'latitude', 'longitude'],
                        properties: {
                          client_uuid: { type: 'string', format: 'uuid' },
                          latitude: { type: 'number' },
                          longitude: { type: 'number' },
                          event_type: { oneOf: [{ type: 'integer' }, { type: 'string' }] },
                          description: { type: 'string' },
                          direction: { type: 'number' },
                          captured_at: { type: 'string', format: 'date-time' },
                          photo_data_url: { type: 'string' },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: {
            200: { description: 'Per-item sync results (synced / duplicate / rejected)' },
            401: { description: 'Authentication required' },
          },
        },
      },
      '/api/geofences': {
        get: {
          tags: ['Geofence Watch Zones'],
          summary: 'List Active Geofence Watch Zones with Live PostGIS Event Counts',
          responses: { 200: { description: 'Active watch zones list' } },
        },
        post: {
          tags: ['Geofence Watch Zones'],
          summary: 'Create a Circular Geographic Watch Zone',
          responses: { 201: { description: 'Created watch zone' }, 400: { description: 'Invalid input' } },
        },
      },
      '/api/geofences/{id}/events': {
        get: {
          tags: ['Geofence Watch Zones'],
          summary: 'Query GeoJSON Events Inside a Watch Zone (PostGIS ST_DWithin + Metric Distance)',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', example: 1 } }],
          responses: { 200: { description: 'GeoJSON FeatureCollection sorted by distance_m' } },
        },
      },
      '/api/geofences/{id}/georss.xml': {
        get: {
          tags: ['Geofence Watch Zones'],
          summary: 'GeoRSS / Atom Feed for a Watch Zone',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', example: 1 } }],
          responses: { 200: { description: 'Atom XML feed with georss:point elements' } },
        },
      },
      '/api/geofences/check': {
        post: {
          tags: ['Geofence Watch Zones'],
          summary: 'Check if Coordinates Trigger Any Active Watch Zone',
          responses: { 200: { description: 'Triggered watch zones with distance in meters' } },
        },
      },
      '/health': {
        get: {
          tags: ['System'],
          summary: 'Database and Server Health Check',
          responses: {
            200: { description: 'OK' },
            500: { description: 'Database unavailable' },
          },
        },
      },
    },
  };
}

function buildSwaggerHtml(specUrl) {
  const safeUrl = String(specUrl || '/api/ogc/api').replace(/"/g, '&quot;');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>DiDE — OGC API &amp; MVT Documentation</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui.css" />
  <style>
    body { margin: 0; background: #fafafa; }
    .dide-doc-banner {
      background: #0f172a; color: #f8fafc; padding: 12px 20px;
      display: flex; align-items: center; justify-content: space-between;
      font-family: system-ui, -apple-system, sans-serif; font-size: 14px;
    }
    .dide-doc-banner a { color: #38bdf8; text-decoration: none; font-weight: 600; }
  </style>
</head>
<body>
  <div class="dide-doc-banner">
    <span><strong>DiDE Geospatial API</strong> — OGC API Features (Part 1: Core) &bull; PostGIS MVT &bull; Offline PWA Sync</span>
    <a href="/">&larr; Back to DiDE Map</a>
  </div>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui-bundle.js"></script>
  <script>
    window.onload = function () {
      window.ui = SwaggerUIBundle({
        url: "${safeUrl}",
        dom_id: '#swagger-ui',
        deepLinking: true,
        presets: [SwaggerUIBundle.presets.apis],
        layout: 'BaseLayout'
      });
    };
  </script>
</body>
</html>`;
}

module.exports = { buildOpenApiSpec, buildSwaggerHtml };
