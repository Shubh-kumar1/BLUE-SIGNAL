"""Connected components of the 500 metre neighbourhood graph."""
from sqlalchemy import text

EDGES = """
SELECT a.id,b.id FROM reports a JOIN reports b ON a.id < b.id
 AND ST_DWithin(
   CAST(ST_SetSRID(ST_MakePoint(a.longitude,a.latitude),4326) AS geography),
   CAST(ST_SetSRID(ST_MakePoint(b.longitude,b.latitude),4326) AS geography),500)
WHERE a.latitude BETWEEN -90 AND 90 AND a.longitude BETWEEN -180 AND 180
 AND b.latitude BETWEEN -90 AND 90 AND b.longitude BETWEEN -180 AND 180
 AND a.created_at BETWEEN now()-interval '24 hours' AND now()
 AND b.created_at BETWEEN now()-interval '24 hours' AND now()
 AND a.id = ANY(:ids) AND b.id = ANY(:ids)
"""


def components(edges):
    parents = {}

    def root(i):
        parents.setdefault(i, i)
        while parents[i] != i:
            parents[i] = parents[parents[i]]
            i = parents[i]
        return i

    for a, b in edges:
        x, y = root(a), root(b)
        parents[max(x, y)] = min(x, y)
    groups = {}
    for i in sorted(parents):
        groups.setdefault(root(i), []).append(i)
    return sorted((g for g in groups.values() if len(g) >= 3), key=lambda g: (-len(g), g[0]))


def clusters(db, ids):
    if db.get_bind().dialect.name != "postgresql" or not db.scalar(
        text("SELECT to_regclass('ix_reports_geog') IS NOT NULL")
    ):
        return None
    return components(db.execute(text(EDGES), {"ids": ids}))
