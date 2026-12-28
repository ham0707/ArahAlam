# ArahAlam — Depth Points

## Status

Depth Points supports importing a GeoJSON FeatureCollection of discrete bathymetry points, rendering them on the Leaflet map, and persisting the imported dataset in IndexedDB for offline viewing.

The application repository does not currently bundle an official Indonesian bathymetry dataset. The layer therefore starts empty until a dataset is imported. No synthetic or illustrative depth values are displayed.

## GeoJSON format

The file must be a GeoJSON FeatureCollection with a top-level `metadata` object:

```json
{
  "type": "FeatureCollection",
  "metadata": {
    "sourceName": "Dataset provider",
    "sourceUrl": "https://provider.example/data",
    "datasetName": "Dataset name / release",
    "verticalDatum": "MSL"
  },
  "features": [
    {
      "type": "Feature",
      "geometry": {
        "type": "Point",
        "coordinates": [110.5, -6.7]
      },
      "properties": {
        "depth_m": 12.4
      }
    }
  ]
}
```

- Coordinates follow GeoJSON order: longitude, latitude.
- `depth_m` is positive depth below the stated vertical datum, in metres.
- Source name, HTTPS source URL, dataset name, and vertical datum are mandatory.
- Invalid points are skipped. A file with no valid points is rejected.
- Maximum import size is 10 MB and maximum feature count is 20,000.
- The currently imported dataset replaces the previously imported dataset only after validation and successful IndexedDB persistence.

## Data provenance and safety

BATNAS from Badan Informasi Geospasial is the preferred national source to investigate for Indonesian waters. Confirm the actual dataset coverage, licence/terms, resolution, vertical datum, and metadata before conversion to this GeoJSON format. Do not label an arbitrary conversion as BATNAS.

GEBCO global grids can be useful for broad context, but GEBCO explicitly states its grids must not be used for navigation or other safety-at-sea purposes. Never treat this layer as a charted depth, a live sounding, or proof that a route is safe. Keep official nautical charts and current hydrographic information as the authoritative navigation reference.

## Current limitation

The feature is an offline-capable point display/import layer, not a depth-sounder integration, contour generator, or route safety engine. The repository currently contains no official depth-point data file. Device testing is required for import, persistence after restart, map rendering, and offline use.
