from collections import Counter
from datetime import datetime, timedelta, timezone
from math import asin, cos, radians, sin, sqrt

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.post import Post
from app.models.report import Report

RADIUS_KM = 1
WINDOW = timedelta(hours=24)
SOURCE_LIMIT = 10


def _distance_km(lat: float, lon: float, other_lat: float, other_lon: float) -> float:
    a = sin(radians(other_lat - lat) / 2) ** 2
    a += cos(radians(lat)) * cos(radians(other_lat)) * sin(radians(other_lon - lon) / 2) ** 2
    return 6371 * 2 * asin(sqrt(min(1, a)))


def _utc(value: datetime) -> datetime:
    # SQLite returns naive values for timezone-aware columns.
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def build_hotspot_digest(db: Session, anchor: Report, now: datetime) -> dict:
    """Aggregate nearby reports in two consecutive, non-overlapping windows."""
    latitude, longitude = anchor.latitude, anchor.longitude
    cutoff = now - WINDOW
    rows = db.execute(
        select(Report, Post.title)
        .join(Post, Post.id == Report.post_id)
        .where(
            Report.created_at >= cutoff - WINDOW,
            Report.created_at <= now,
            Report.latitude.between(latitude - 0.01, latitude + 0.01),
            Report.longitude.is_not(None),
        )
        .order_by(Report.created_at.desc(), Report.id.desc())
    )
    previous_count = current_count = verified_count = 0
    urgency = Counter()
    flood_types = Counter()
    sources = []
    for report, title in rows:
        if _distance_km(latitude, longitude, report.latitude, report.longitude) > RADIUS_KM:
            continue
        timestamp = _utc(report.created_at)
        if timestamp < cutoff:
            previous_count += 1
            continue
        current_count += 1
        verified_count += int(report.verified)
        urgency[report.urgency_level or "Unclassified"] += 1
        if report.flood_type:
            flood_types[report.flood_type] += 1
        if len(sources) < SOURCE_LIMIT:
            sources.append({
                "report_id": report.id, "title": title, "created_at": timestamp,
                "urgency": report.urgency_level, "flood_type": report.flood_type,
                "verified": report.verified,
            })

    return {
        "radius_km": RADIUS_KM, "window_hours": 24, "as_of": now,
        "current_count": current_count, "previous_count": previous_count,
        "change": current_count - previous_count, "verified_count": verified_count,
        "urgency_counts": dict(sorted(urgency.items())),
        "flood_type_counts": dict(sorted(flood_types.items())),
        "mixed_flood_labels": len(flood_types) > 1,
        "sources": sources,
    }
