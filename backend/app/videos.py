"""Optional evidence. Report creation never depends on this module's storage."""
from time import time
from typing import Literal
from sqlalchemy import tuple_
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


Kind = Literal["video", "photo", "audio"]
MIME = {"video": "video/webm", "audio": "audio/wav", "photo": "image/jpeg"}


class Part(Base):
    __tablename__ = "video_parts"
    report_id: Mapped[int] = mapped_column(ForeignKey("reports.id", ondelete="CASCADE"), primary_key=True)
    start: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(8), primary_key=True, server_default="video")
    upload: Mapped[str] = mapped_column(String(36))
    created: Mapped[int] = mapped_column(default=lambda: int(time()))
    total: Mapped[int]
    content: Mapped[bytes] = mapped_column(LargeBinary)


def check(db, rid, uid, upload, kind):
    if not db.scalar(select(Report.id).where(Report.id == rid, Report.user_id == uid)):
        raise HTTPException(404)
    part = db.get(Part, (rid, 0, kind))
    if part and part.upload != str(upload):
        raise HTTPException(409)
    return part


def size(db, rid, kind):
    return db.scalar(select(func.sum(func.length(Part.content))).where(Part.report_id == rid, Part.kind == kind)) or 0


@router.get("/post/{pid}/report")
def resolve(pid: int, db: Session = Depends(get_db), user=Depends(citizen_user)):
    rid = db.scalar(select(Report.id).where(Report.post_id == pid, Report.user_id == user.id))
    if not rid:
        raise HTTPException(404)
    return {"id": rid}


@router.get("/{rid}/{upload}")
def progress(rid: int, upload: UUID, kind: Kind = "video", db: Session = Depends(get_db), user=Depends(citizen_user)):
    check(db, rid, user.id, upload, kind)
    return {"offset": size(db, rid, kind)}


@router.put("/{rid}/{upload}")
def append(rid: int, upload: UUID, offset: int, total: int, kind: Kind = "video",
           data: bytes = Body(media_type="application/octet-stream"),
           db: Session = Depends(get_db), user=Depends(citizen_user)):
    if not (0 <= offset < total <= LIMIT and offset % CHUNK == 0
            and len(data) == min(CHUNK, total - offset)):
        raise HTTPException(422)
    if kind == "audio" and total > 480044:
        raise HTTPException(413)
    if offset == 0 and not {
        "photo": data.startswith(b"\xff\xd8\xff"),
        "video": data.startswith(b"\x1a\x45\xdf\xa3") and b"webm" in data[:128],
        "audio": data.startswith(b"RIFF") and data[8:16] == b"WAVEfmt " and
                 data[20:28] == b"\x01\x00\x01\x00\x80\x3e\x00\x00" and data[36:40] == b"data"
                 and int.from_bytes(data[40:44], "little") == total - 44,
    }[kind]:
        raise HTTPException(415)
    # Serialize quota reservations and appends across all PostgreSQL workers.
    if db.get_bind().dialect.name == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(230172)"))
    first = check(db, rid, user.id, upload, kind)
    if first and first.total != total:
        raise HTTPException(409)
    current = size(db, rid, kind)
    if offset < current:
        prior = db.get(Part, (rid, offset, kind))
        if prior and prior.content == data:
            return {"offset": current}
        raise HTTPException(409)
    if offset != current:
        raise HTTPException(409)
    if not first:
        # Reclaim only unfinished reservations after a week without progress.
        stale = (select(Part.report_id, Part.kind).group_by(Part.report_id, Part.kind)
                 .having(func.max(Part.created) < int(time()) - 7 * 86400,
                         func.sum(func.length(Part.content)) < func.max(Part.total)))
        db.execute(delete(Part).where(tuple_(Part.report_id, Part.kind).in_(stale)).execution_options(synchronize_session=False))
        reserved = db.scalar(select(func.sum(Part.total)).where(Part.start == 0)) or 0
        if reserved + total > BUDGET:
            raise HTTPException(507, "Media capacity reached")
    db.add(Part(report_id=rid, kind=kind, start=offset, total=total, upload=str(upload), content=data))
    db.commit()
    return {"offset": current + len(data)}


@router.get("/{rid}")
def playback(rid: int, kind: Kind = "video", db: Session = Depends(get_db), user=Depends(authority_user)):
    first = db.get(Part, (rid, 0, kind))
    if not first or size(db, rid, kind) != first.total:
        raise HTTPException(404)
    chunks = db.scalars(select(Part.content).where(Part.report_id == rid, Part.kind == kind).order_by(Part.start))
    return Response(b"".join(chunks), media_type=MIME[kind],
                    headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})
