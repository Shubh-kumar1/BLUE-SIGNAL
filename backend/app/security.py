import hashlib
import hmac
import os
import re
from pathlib import Path

import jwt
from fastapi import Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from werkzeug.security import check_password_hash, generate_password_hash

from app.database import get_db
from app.models.user import User

SECRET_KEY = os.getenv("SECRET_KEY")
ALGORITHM = "HS256"
LOGIN_PUBLIC = Path(__file__).with_name("login-public.pem").read_bytes()


def session_claims(token: str, practice=False):
    # The two issuers have separate fixed algorithms, keys and audiences.
    if jwt.get_unverified_header(token).get("alg") == "EdDSA":
        return jwt.decode(token, LOGIN_PUBLIC, algorithms=["EdDSA"],
                          issuer="bluesignal-login-v1",
                          audience="practice" if practice else "bluesignal-api",
                          options={"require": ["exp", "iat", "aud", "iss"] +
                                   (["practice"] if practice else ["username", "role", "sub"])})
    if practice:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM], audience="practice",
                          options={"require": ["exp", "aud", "practice"]})
    return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])


def hash_password(password: str) -> str:
    return generate_password_hash(password)


def verify_password(password: str, hashed: str) -> bool:
    if hashed.startswith(("scrypt:", "pbkdf2:")):
        return check_password_hash(hashed, password)
    if re.fullmatch(r"[a-fA-F0-9]{64}", hashed):
        legacy_hash = hashlib.sha256(password.encode()).hexdigest()
        return hmac.compare_digest(legacy_hash, hashed)
    return False


def is_legacy_password_hash(hashed: str) -> bool:
    return re.fullmatch(r"[a-fA-F0-9]{64}", hashed) is not None


def decode_bearer(authorization: str | None) -> dict:
    if not authorization:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, {"error": "No token provided"})
    parts = authorization.split()
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, {"error": "No token provided"})
    try:
        payload = session_claims(parts[1])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, {"error": "Token has expired"})
    except jwt.InvalidTokenError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, {"error": "Invalid token"})
    if not isinstance(payload, dict) or not isinstance(payload.get("username"), str):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, {"error": "Invalid token"})
    return payload


def decode_query_token(token: str | None) -> dict:
    if not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, {"error": "No token provided"})
    try:
        payload = session_claims(token)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, {"error": "Token has expired"})
    except jwt.InvalidTokenError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, {"error": "Invalid token"})
    if not isinstance(payload, dict) or not isinstance(payload.get("username"), str):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, {"error": "Invalid token"})
    return payload


def current_user(
    authorization: str | None = Header(default=None, alias="Authorization"),
    db: Session = Depends(get_db),
) -> User:
    payload = decode_bearer(authorization)
    user = db.scalar(select(User).where(User.username == payload["username"]))
    if not user or ("sub" in payload and str(user.id) != payload["sub"]):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, {"error": "User not found"})
    return user


def citizen_user(user: User = Depends(current_user)) -> User:
    if user.role != "citizen":
        raise HTTPException(status.HTTP_403_FORBIDDEN, {"error": "Unauthorized"})
    return user


def authority_user(user: User = Depends(current_user)) -> User:
    if user.role != "authority":
        raise HTTPException(status.HTTP_403_FORBIDDEN, {"error": "Unauthorized"})
    return user


def query_user(db: Session, token: str | None, required_role: str | None = None) -> User:
    payload = decode_query_token(token)
    user = db.scalar(select(User).where(User.username == payload["username"]))
    if not user or ("sub" in payload and str(user.id) != payload["sub"]):
        raise HTTPException(status.HTTP_403_FORBIDDEN, {"error": "Unauthorized"})
    if required_role and user.role != required_role:
        raise HTTPException(status.HTTP_403_FORBIDDEN, {"error": "Unauthorized"})
    return user
