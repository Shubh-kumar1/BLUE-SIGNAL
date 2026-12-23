#!/usr/bin/env bash
# CI-only drill. The container and network are created by quality.yml.
set -euo pipefail
case "$1" in pg) ext=vector;; geo) ext=postgis;; *) exit 2;; esac
docker exec -i "$1" bash -se -- "$ext" <<'DRILL'
set -euo pipefail
db="restore_${RANDOM}_${RANDOM}"
work=$(mktemp -d)
source_db=(psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres)
"${source_db[@]}" <<'SQL'
BEGIN;
INSERT INTO users(username,email,password,role) VALUES
 ('dr_c','c@example.invalid','disabled','citizen'),('dr_a','a@example.invalid','disabled','authority');
INSERT INTO posts(user_id,title,description) SELECT id,'DR fixture','Synthetic flood' FROM users WHERE username='dr_c';
INSERT INTO reports(post_id,user_id,latitude,longitude,verified,verified_by,browser_analysis)
 SELECT id,user_id,19.05,72.85,true,(SELECT id FROM users WHERE username='dr_a'),'{"test":true}' FROM posts WHERE title='DR fixture';
INSERT INTO ai_jobs(report_id,status) SELECT id,'completed' FROM reports;
INSERT INTO report_photos(post_id,content_type,content) SELECT id,'image/jpeg',decode('ffd80102ffd9','hex') FROM posts;
COMMIT;
SQL
if [[ $1 == vector ]]; then
  "${source_db[@]}" -c "INSERT INTO report_vectors(report_id,embedding,model) SELECT id,array_fill(0.1::real,ARRAY[384])::vector,'fixture' FROM reports"
fi
pg_dump -U postgres -d postgres -Fc --no-owner --no-acl -f "$work/archive"
pg_restore --list "$work/archive" >/dev/null
head -c 64 "$work/archive" > "$work/truncated"
if pg_restore -f /dev/null "$work/truncated" 2>/dev/null; then exit 1; fi
createdb -U postgres -T template0 "$db"
pg_restore -U postgres --no-owner --no-acl --exit-on-error --single-transaction -d "$db" "$work/archive"
restored=(psql -X -At -v ON_ERROR_STOP=1 -U postgres -d "$db")
[[ $("${restored[@]}" -c "SELECT count(*) FROM reports r JOIN posts p ON p.id=r.post_id JOIN users u ON u.id=r.verified_by JOIN ai_jobs j ON j.report_id=r.id JOIN report_photos f ON f.post_id=p.id WHERE r.verified AND u.role='authority' AND j.status='completed' AND r.browser_analysis->>'test'='true' AND encode(f.content,'hex')='ffd80102ffd9' AND p.title='DR fixture'") == 1 ]]
[[ $("${restored[@]}" -c 'SELECT version_num FROM alembic_version') == $("${source_db[@]}" -Atc 'SELECT version_num FROM alembic_version') ]]
if [[ $1 == vector ]]; then
  [[ $("${restored[@]}" -c 'SELECT vector_dims(embedding) FROM report_vectors') == 384 ]]
else
  [[ $("${restored[@]}" -c "SELECT ST_DWithin(geo_point,'POINT(72.85 19.05)'::geography,1) AND (SELECT indisvalid FROM pg_index WHERE indexrelid='ix_reports_geog'::regclass) FROM reports") == t ]]
fi
echo "Restore verified with $1 including photo bytes, review, scores, job, migration and truncation rejection"
DRILL
