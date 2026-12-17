"""Web Push delivery is best effort and always happens after the report commits."""
import base64
import json
import logging
import os
import re
from uuid import uuid4

import requests
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from pywebpush import webpush, WebPushException
from sqlalchemy import ForeignKey, String, delete, func, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.database import Base, SessionLocal, get_db
from app.models.user import User
from app.security import current_user

router = APIRouter(prefix="/api/push")
logger = logging.getLogger(__name__)
# Never forward requests to arbitrary URLs, ports, userinfo or redirects.
PROVIDER = re.compile(
    r"https://(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|"
    r"(?:[a-z0-9-]+\.)?push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)"
    r"/[a-zA-Z0-9_./:?%+=&~-]+"
)


class Subscription(Base):
    __tablename__ = "push_subscriptions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    endpoint: Mapped[str] = mapped_column(String(1500), unique=True)
    p256dh: Mapped[str] = mapped_column(String(87))
    auth: Mapped[str] = mapped_column(String(22))


class Keys(BaseModel):
    p256dh: str = Field(pattern=r"^[\w-]{87}$")
    auth: str = Field(pattern=r"^[\w-]{22}$")


class Device(BaseModel):
    endpoint: str = Field(max_length=1500)
    keys: Keys


def decode(value):
    return base64.b64decode(value + "=" * (-len(value) % 4), altchars=b"-_", validate=True)


@router.get("/key")
def public_key(user: User = Depends(current_user)):
    secret = os.getenv("VAPID_PRIVATE_KEY")
    if not secret:
        raise HTTPException(503, "Push unavailable")
    key = ec.derive_private_key(int.from_bytes(decode(secret), "big"), ec.SECP256R1())
    point = key.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
    return {"key": base64.urlsafe_b64encode(point).decode().rstrip("=")}


@router.post("/subscriptions")
def subscribe(device: Device, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not PROVIDER.fullmatch(device.endpoint):
        raise HTTPException(400, "Unsupported push service")
    try:
        ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), decode(device.keys.p256dh))
        if len(decode(device.keys.auth)) != 16:
            raise ValueError
    except ValueError:
        raise HTTPException(400, "Invalid subscription")
    row = db.scalar(select(Subscription).where(Subscription.endpoint == device.endpoint))
    if row:
        if row.user_id != user.id or row.auth != device.keys.auth or row.p256dh != device.keys.p256dh:
            raise HTTPException(409, "Reset this browser subscription")
    else:
        if db.scalar(select(func.count()).select_from(Subscription).where(Subscription.user_id == user.id)) >= 10:
            raise HTTPException(429, "Too many devices")
        row = Subscription(endpoint=device.endpoint, user_id=user.id, **device.keys.model_dump())
        db.add(row)
        db.commit()
    return {"id": row.id}


@router.delete("/subscriptions/{device_id}")
def unsubscribe(device_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(delete(Subscription).where(Subscription.id == device_id, Subscription.user_id == user.id))
    db.commit()
    return {"ok": True}


class ProviderSession(requests.Session):
    def post(self, *args, **kwargs):
        kwargs["allow_redirects"] = False
        return super().post(*args, **kwargs)


def notify(report_id: int, citizen_id: int | None = None):
    secret = os.getenv("VAPID_PRIVATE_KEY")
    if not secret:
        return
    try:
        audience = User.role == "authority" if citizen_id is None else (
            (User.role == "citizen") & (User.id == citizen_id)
        )
        with SessionLocal() as db:
            devices = db.scalars(select(Subscription).join(User).where(audience)).all()
        with ProviderSession() as session:
            for device in devices:
                try:
                    webpush(
                        subscription_info={"endpoint": device.endpoint,
                                           "keys": {"auth": device.auth, "p256dh": device.p256dh}},
                        data=json.dumps({"kind": "new" if citizen_id is None else "verified",
                                         "report": report_id, "device": device.id}),
                        vapid_private_key=secret,
                        vapid_claims={"sub": "https://blue-signal.vercel.app"},
                        requests_session=session, timeout=6, ttl=3600,
                    )
                except WebPushException as exc:
                    if getattr(exc.response, "status_code", None) in (404, 410):
                        with SessionLocal() as db:
                            db.execute(delete(Subscription).where(Subscription.id == device.id))
                            db.commit()
                    else:
                        logger.warning("Push provider declined a notification")
                except Exception:
                    logger.warning("Push delivery failed")
    except Exception:
        logger.warning("Push delivery unavailable")
