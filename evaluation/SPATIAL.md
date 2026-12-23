# Authority hotspots

Open **Authority → Flood map → Hotspots**. Choose a count badge or an area name, then choose a report to inspect its pin and evidence. Heatmap shows screen density. Hotspots uses distances on Earth, so zooming the map does not change membership.

## Rule and limitations

The layer uses the newest 500 valid mapped reports matching the dashboard filters within 24 hours. Each pair within 500 metres forms a link. Each connected group of at least three reports appears once. Two ends of a chain can be farther than 500 metres apart. The badge sits on the most recent report. Pending and verified reports both count by default. Select the verified filter for a narrower view.

A hotspot signals concentrated reporting. Repeated submissions may inflate counts. It is neither an inundation boundary nor a forecast. Locations without reports may still be affected.

## Data path

- [Migration](../backend/alembic/versions/0008_spatial.py) stores valid coordinates as generated WGS84 geography points and builds a GiST index. Both Neon and FastAPI writes use the same expression. The migration skips hosts without PostGIS support.
- The authority-only POST endpoint `/api/auth/authority/clusters` accepts 3–500 integer IDs. [PostGIS](../backend/app/services/spatial.py) checks report timestamps and geodesic distance. Connected components use the resulting pairs. No titles, photographs or coordinates are sent in the request.
- The practice feed stays in the browser. A slow API produces a labelled approximate view after 1.5 seconds. The browser uses spherical distances, so boundary cases can differ from PostGIS. A successful response replaces this approximation. Isolated pins remain available on the Pins tab.

## Reproduction

[The Docker job](../.github/workflows/quality.yml) runs an isolated PostGIS container, migrates an empty database, then applies the spatial migration to a temporary synthetic table. [The harness](../backend/tests/spatial_bench.py) checks missing coordinates, repeated points, the date line, time exclusion, filtered IDs and chains. The 500 m lookup compares a sequential scan to an index-eligible query, checks the actual query plan and confirms equal counts. Each measurement takes the median of 15 runs after one warmup with JIT disabled. Clustering includes the SQL join, result transfer to Python and grouping. Browser rendering and public network latency are excluded.

## Recorded results

[CI run 51303992942](https://github.com/Shubh-kumar1/BLUE-SIGNAL/actions/runs/51303992942) used 20,010 synthetic rows.

| Operation | Median | Result |
| --- | ---: | --- |
| Sequential radius lookup | 20.337 ms | 69 matches |
| GiST radius lookup | 0.229 ms | 69 matches |
| Connected components for 500 nearby reports | 57.145 ms | One group of 500 |

The indexed lookup took 98.9% less time in this run. The difference applies to that lookup only. Query plans and timings depend on data distribution and runner load.
