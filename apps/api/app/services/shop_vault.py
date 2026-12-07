from __future__ import annotations

import base64
import hashlib
import hmac
import os
import re

from app.core.config import settings

_FB_ID = re.compile(r"^\d{6,20}$")


def parse_account_line(line: str) -> tuple[str, str, str, str, str, str] | None:
    raw = line.strip()
    if not raw or raw.startswith("#"):
        return None
    parts = [part.strip() for part in raw.split(":")]
    if len(parts) != 6 or any(not part for part in parts):
        raise ValueError("потрібно 6 полів через двокрапку")
    login, password, email, email_password, fb_user_id, totp = parts
    if len(login) > 256 or len(password) > 128 or len(email) > 256 or len(email_password) > 128 or len(totp) > 64:
        raise ValueError("поле задовге")
    if not _FB_ID.fullmatch(fb_user_id):
        raise ValueError("id профілю має бути числом")
    return login, password, email, email_password, fb_user_id, totp


def delivery_line(parts: tuple[str, str, str, str, str, str]) -> str:
    return ":".join(parts)


def seal(text: str) -> str:
    key = hashlib.sha256(settings.secret_key.encode()).digest()
    nonce = os.urandom(16)
    data = text.encode()
    stream = _keystream(key, nonce, len(data))
    cipher = bytes(a ^ b for a, b in zip(data, stream))
    mac = hmac.new(key, nonce + cipher, hashlib.sha256).digest()
    return base64.b64encode(nonce + mac + cipher).decode()


def open_secret(token: str) -> str:
    key = hashlib.sha256(settings.secret_key.encode()).digest()
    raw = base64.b64decode(token.encode())
    nonce, mac, cipher = raw[:16], raw[16:48], raw[48:]
    expected = hmac.new(key, nonce + cipher, hashlib.sha256).digest()
    if not hmac.compare_digest(mac, expected):
        raise ValueError("пошкоджений запис")
    stream = _keystream(key, nonce, len(cipher))
    return bytes(a ^ b for a, b in zip(cipher, stream)).decode()


def mask_login(login: str) -> str:
    if "@" in login:
        name, domain = login.split("@", 1)
        head = name[:2]
        return f"{head}***@{domain}"
    if len(login) <= 4:
        return "****"
    return f"{login[:2]}***{login[-2:]}"


def _keystream(key: bytes, nonce: bytes, nbytes: int) -> bytes:
    out = bytearray()
    counter = 0
    while len(out) < nbytes:
        out += hmac.new(key, nonce + counter.to_bytes(4, "big"), hashlib.sha256).digest()
        counter += 1
    return bytes(out[:nbytes])
