"""Disposable PostGIS CI benchmark. Only a temporary reports table is populated."""
from statistics import median
from time import perf_counter
from sqlalchemy import text
from app.database import engine
from app.services.spatial import components, EDGES

with engine.connect() as db:
    run = lambda sql: db.execute(text(sql))
    definition = run("SELECT pg_get_indexdef('ix_reports_geog'::regclass)").scalar_one()
    run("CREATE TEMP TABLE reports(id int PRIMARY KEY, latitude float8, longitude float8, created_at timestamptz DEFAULT now())")
    run("""INSERT INTO pg_temp.reports(id,latitude,longitude) VALUES
        (1,0,0),(2,0,.004),(3,0,.008),(4,0,.03),(5,NULL,0),
        (6,0,179.999),(7,0,-179.999),(8,0,180),(9,0,.001),(10,0,0)""")
    run("UPDATE pg_temp.reports SET created_at=now()-interval '25 hours' WHERE id=9")
    run("""INSERT INTO pg_temp.reports(id,latitude,longitude)
           SELECT i+10,19+(i/200)*.001,72+(i%200)*.001 FROM generate_series(1,20000) i""")
    run(definition.replace("public.reports", "pg_temp.reports"))
    run("ANALYZE pg_temp.reports")
    def groups(ids):
        return components(db.execute(text(EDGES), {"ids": ids}))
    assert groups(list(range(1,11))) == [[1,2,3,10],[6,7,8]]
    assert groups([1,3,5,9]) == []
    sql = """SELECT count(*) FROM reports WHERE latitude BETWEEN -90 AND 90
        AND longitude BETWEEN -180 AND 180 AND ST_DWithin(
        CAST(ST_SetSRID(ST_MakePoint(longitude,latitude),4326) AS geography),
        CAST(ST_SetSRID(ST_MakePoint(72.1,19.05),4326) AS geography),500)"""
    def measure(fn):
        result = fn()
        times = []
        for _ in range(15):
            start = perf_counter()
            assert fn() == result
            times.append((perf_counter()-start)*1000)
        return result, round(median(times),3)
    for mode in ("off","on"):
        run("SET LOCAL enable_seqscan="+("off" if mode=="on" else "on"))
        statement = sql + " /* " + mode + " */"
        run("SET LOCAL enable_indexscan="+mode)
        run("SET LOCAL enable_bitmapscan="+mode)
        plan = str(run("EXPLAIN (FORMAT JSON) "+statement).scalar_one())
        print(plan[:1200],flush=True)
        assert ("ix_reports_geog" in plan) == (mode == "on")
        n, ms = measure(lambda: run(statement).scalar_one())
        if mode == "off":
            baseline = n
        assert n == baseline and n > 0
        print("Spatial radius",mode,n,ms,"ms",flush=True)
    run("SET LOCAL enable_seqscan=on")
    result, ms = measure(lambda: groups(list(range(11,511))))
    assert sum(map(len,result)) == 500
    print("Spatial clusters",len(result),ms,"ms",flush=True)
