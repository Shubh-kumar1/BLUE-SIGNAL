# BlueSignal data model

## Database relationships

Users own posts and reports. A report points to its post and author. A separate verified_by reference identifies the reviewer. Votes connect users to posts. report_photos uses post_id as its primary key and stores bytes plus content type. An optional photo belongs to the post, so never join it using a report ID.

ai_jobs has a unique report_id, status, attempt count, lock timestamp and lifecycle timestamps. report_vectors holds a 384-dimensional embedding per indexed report when pgvector is available. browser_analysis stores structured review data. Push subscriptions are sensitive delivery endpoints.

The head at this snapshot is 0008_spatial. Revision 0007_vectors conditionally creates vector storage. Revision 0008_spatial conditionally creates geo_point and ix_reports_geog. Check installed extensions and actual indexes as well as the revision. A skipped optional extension needs an explicit migration plan later.

Use backend/app/models and backend/alembic/versions as schema authorities. AI job completion, incident verification and reviewed model labels are distinct events. Access checks and storage retention apply to photos, exact coordinates and identifiers.

```mermaid
erDiagram
    users ||--o{ posts : creates
    users ||--o{ reports : submits
    users o|--o{ reports : verifies
    posts ||--o{ reports : describes
    posts ||--o| report_photos : stores
    users ||--o{ votes : casts
    posts ||--o{ votes : receives
    reports ||--o| ai_jobs : schedules
    reports ||--o| report_vectors : indexes
```

Check [models](backend/app/models), [push delivery](backend/app/push.py) and [migrations](backend/alembic/versions) before changing a relationship.
