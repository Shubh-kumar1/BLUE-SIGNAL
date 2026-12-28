"""Optional evidence. Report creation never depends on this module's storage."""
from time import time
from uuid import UUID
from fastapi import APIRouter, Body, Depends, HTTPException, Response
from sqlalchemy import delete, ForeignKey, LargeBinary, String, func, select, text
from sqlalchemy.orm import Mapped, Session, mapped_column
from app.database import Base, get_db
from app.models.report import Report
from app.security import citizen_user, authority_user

router = APIRouter(prefix="/api/videos")
CHUNK = 256 * 1024
LIMIT = 16 * CHUNK
BUDGET = 8 * LIMIT


class Part(Base):
    __tablename__ = "video_parts"
    report_id: Mapped[int] = mapped_column(ForeignKey("reports.id", ondelete="CASCADE"), primary_key=True)
    start: Mapped[int] = mapped_column(primary_key=True)
    upload: Mapped[str] = mapped_column(String(36))
    created: Mapped[int] = mapped_column(default=lambda: int(time()))
    total: Mapped[int]
    content: Mapped[bytes] = mapped_column(LargeBinary)


def check(db, rid, uid, upload):
    if not db.scalar(select(Report.id).where(Report.id == rid, Report.user_id == uid)):
        raise HTTPException(404)
    part = db.get(Part, (rid, 0))
    if part and part.upload != str(upload):
        raise HTTPException(409)
    return part


def size(db, rid):
    return db.scalar(select(func.sum(func.length(Part.content))).where(Part.report_id == rid)) or 0


@router.get("/post/{pid}/report")
def resolve(pid: int, db: Session = Depends(get_db), user=Depends(citizen_user)):
    rid = db.scalar(select(Report.id).where(Report.post_id == pid, Report.user_id == user.id))
    if not rid:
        raise HTTPException(404)
    return {"id": rid}


@router.get("/{rid}/{upload}")
def progress(rid: int, upload: UUID, db: Session = Depends(get_db), user=Depends(citizen_user)):
    check(db, rid, user.id, upload)
    return {"offset": size(db, rid)}


@router.put("/{rid}/{upload}")
def append(rid: int, upload: UUID, offset: int, total: int,
           data: bytes = Body(media_type="application/octet-stream"),
           db: Session = Depends(get_db), user=Depends(citizen_user)):
    if not (0 <= offset < total <= LIMIT and offset % CHUNK == 0
            and len(data) == min(CHUNK, total - offset)):
        raise HTTPException(422)
    if offset == 0 and (not data.startswith(b"\x1a\x45\xdf\xa3") or b"webm" not in data[:128]):
        raise HTTPException(415)
    # Serialize quota reservations and appends across all PostgreSQL workers.
    if db.get_bind().dialect.name == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(230172)"))
    first = check(db, rid, user.id, upload)
    if first and first.total != total:
        raise HTTPException(409)
    current = size(db, rid)
    if offset < current:
        prior = db.get(Part, (rid, offset))
        if prior and prior.content == data:
            return {"offset": current}
        raise HTTPException(409)
    if offset != current:
        raise HTTPException(409)
    if not first:
        # Reclaim only unfinished reservations after a week without progress.
        stale = (select(Part.report_id).group_by(Part.report_id)
                 .having(func.max(Part.created) < int(time()) - 7 * 86400,
                         func.sum(func.length(Part.content)) < func.max(Part.total)))
        db.execute(delete(Part).where(Part.report_id.in_(stale)).execution_options(synchronize_session=False))
        reserved = db.scalar(select(func.sum(Part.total)).where(Part.start == 0)) or 0
        if reserved + total > BUDGET:
            raise HTTPException(507, "Video capacity reached")
    db.add(Part(report_id=rid, start=offset, total=total, upload=str(upload), content=data))
    db.commit()
    return {"offset": current + len(data)}


@router.get("/{rid}")
def playback(rid: int, db: Session = Depends(get_db), user=Depends(authority_user)):
    first = db.get(Part, (rid, 0))
    if not first or size(db, rid) != first.total:
        raise HTTPException(404)
    chunks = db.scalars(select(Part.content).where(Part.report_id == rid).order_by(Part.start))
    return Response(b"".join(chunks), media_type="video/webm",
                    headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})
