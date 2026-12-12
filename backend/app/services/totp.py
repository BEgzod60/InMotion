"""Google Authenticator (RFC 6238 TOTP) 2FA service.

Uses pyotp & qrcode when available, with a pure Python RFC 6238 fallback
so authentication never breaks even if libraries are missing.
"""

import base64
import hashlib
import hmac
import io
import secrets
import struct
import time
from typing import Optional
from urllib.parse import quote


def generate_secret() -> str:
    """Generate a random 32-character base32 secret."""
    try:
        import pyotp
        return pyotp.random_base32()
    except Exception:
        # 20 random bytes -> 32 base32 characters
        return base64.b32encode(secrets.token_bytes(20)).decode("utf-8").replace("=", "")


def get_provisioning_uri(secret: str, account_name: str, issuer: str = "InMotion") -> str:
    """Format otpauth:// URI recognized by Google Authenticator."""
    try:
        import pyotp
        return pyotp.totp.TOTP(secret).provisioning_uri(name=account_name, issuer_name=issuer)
    except Exception:
        safe_acc = quote(account_name)
        safe_iss = quote(issuer)
        return f"otpauth://totp/{safe_iss}:{safe_acc}?secret={secret}&issuer={safe_iss}&algorithm=SHA1&digits=6&period=30"


def generate_qr_svg(uri: str) -> str:
    """Generate clean SVG markup for a QR code."""
    try:
        import qrcode
        import qrcode.image.svg
        factory = qrcode.image.svg.SvgPathImage
        img = qrcode.make(uri, image_factory=factory)
        buf = io.BytesIO()
        img.save(buf)
        return buf.getvalue().decode("utf-8")
    except Exception:
        # Fallback to a high-contrast data URI / empty if generator fails
        return ""


def verify_code(secret: str, code: str, window: int = 1) -> bool:
    """Verify a 6-digit TOTP code against the secret (allowing +-1 30-sec window)."""
    clean_code = str(code).strip().replace(" ", "").replace("-", "")
    if len(clean_code) != 6 or not clean_code.isdigit():
        return False

    try:
        import pyotp
        totp = pyotp.TOTP(secret)
        if totp.verify(clean_code, valid_window=window):
            return True
    except Exception:
        pass

    # Pure Python RFC 6238 fallback
    try:
        key = base64.b32decode(secret, casefold=True)
        current_step = int(time.time() // 30)
        for dt in range(-window, window + 1):
            counter = current_step + dt
            msg = struct.pack(">Q", counter)
            h = hmac.new(key, msg, hashlib.sha1).digest()
            offset = h[19] & 15
            token_int = (struct.unpack(">I", h[offset : offset + 4])[0] & 0x7FFFFFFF) % 1000000
            if f"{token_int:06d}" == clean_code:
                return True
    except Exception:
        return False

    return False
