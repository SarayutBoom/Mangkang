import base64
import hashlib
import hmac
import json
import os
import time
from sqlmodel import Session, select

from database import User, engine

# คีย์ลับสำหรับเซ็นรับรอง JWT Token (ใน Production สามารถตั้งผ่าน Environment Variable ได้)
SECRET_KEY = os.getenv("MANGKANG_SECRET_KEY", "mangkang-flow-super-secret-key-2026")
TOKEN_EXPIRE_SECONDS = 60 * 60 * 12  # อายุ Token 12 ชั่วโมง

ROLE_LABELS = {
    "Admin": "ผู้ดูแลระบบ",
    "Executive": "ผู้บริหาร",
    "Sales": "ฝ่ายขาย",
    "Warehouse": "ฝ่ายคลังสินค้า",
}


def hash_password(plain_password: str, salt: str | None = None) -> str:
    """เข้ารหัสรหัสผ่านด้วย PBKDF2-HMAC-SHA256 เก็บลงคอลัมน์ password_hash ในตาราง users"""
    actual_salt = salt or base64.urlsafe_b64encode(os.urandom(16)).decode("utf-8")
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        plain_password.encode("utf-8"),
        actual_salt.encode("utf-8"),
        120_000,
    )
    digest_b64 = base64.urlsafe_b64encode(dk).decode("utf-8")
    return f"pbkdf2_sha256${actual_salt}${digest_b64}"


def verify_password(plain_password: str, stored_hash: str) -> bool:
    """ตรวจสอบรหัสผ่านที่กรอกจากหน้า Login เทียบกับ password_hash ในฐานข้อมูล"""
    try:
        algo, salt, _ = stored_hash.split("$", 2)
        if algo != "pbkdf2_sha256":
            return False
        expected = hash_password(plain_password, salt=salt)
        return hmac.compare_digest(expected, stored_hash)
    except ValueError:
        return False


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("utf-8")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def create_access_token(user: User) -> str:
    """สร้าง JWT Token มาตรฐาน (HS256) บรรจุข้อมูล user_id และ role"""
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": user.user_id,
        "email": user.email,
        "role": user.role,
        "exp": int(time.time()) + TOKEN_EXPIRE_SECONDS,
    }
    header_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("utf-8")
    signature = hmac.new(SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
    sig_b64 = _b64url_encode(signature)
    return f"{header_b64}.{payload_b64}.{sig_b64}"


def decode_access_token(token: str) -> dict | None:
    """ตรวจสอบลายเซ็นและวันหมดอายุของ JWT Token"""
    try:
        header_b64, payload_b64, sig_b64 = token.split(".")
        signing_input = f"{header_b64}.{payload_b64}".encode("utf-8")
        expected_sig = hmac.new(SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
        if not hmac.compare_digest(_b64url_encode(expected_sig), sig_b64):
            return None
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if payload.get("exp", 0) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def serialize_user(user: User) -> dict:
    """แปลงข้อมูล User จากฐานข้อมูลให้อยู่ในรูปแบบพร้อมใช้งานบนฝั่ง Frontend (ไม่ส่ง password_hash ออกไป)"""
    return {
        "id": user.user_id,
        "user_id": user.user_id,
        "name": user.full_name,
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role,
        "roleLabel": ROLE_LABELS.get(user.role, user.role),
        "status": "ใช้งานปกติ" if user.status == "ACTIVE" else "ระงับการใช้งาน",
        "db_status": user.status,
    }


def seed_initial_users():
    """สร้างบัญชีผู้ใช้งานเริ่มต้นทั้ง 4 ตำแหน่งลงตาราง users อัตโนมัติ (รหัสผ่านเริ่มต้น: 123456)"""
    with Session(engine) as session:
        existing_user = session.exec(select(User)).first()
        if existing_user:
            return

        default_users = [
            User(
                user_id="U-001",
                full_name="สรายุทธ (บูม)",
                email="boom@mangkang.com",
                password_hash=hash_password("123456"),
                role="Admin",
                status="ACTIVE",
            ),
            User(
                user_id="U-002",
                full_name="คุณธนวัฒน์",
                email="thanawat@mangkang.com",
                password_hash=hash_password("123456"),
                role="Executive",
                status="ACTIVE",
            ),
            User(
                user_id="U-003",
                full_name="พี่นนท์",
                email="non@mangkang.com",
                password_hash=hash_password("123456"),
                role="Sales",
                status="ACTIVE",
            ),
            User(
                user_id="U-004",
                full_name="พี่ณรงค์",
                email="narong@mangkang.com",
                password_hash=hash_password("123456"),
                role="Warehouse",
                status="ACTIVE",
            ),
            User(
                user_id="U-005",
                full_name="พนักงานระงับสิทธิ์ (ทดสอบ)",
                email="suspended@mangkang.com",
                password_hash=hash_password("123456"),
                role="Sales",
                status="SUSPENDED",
            ),
        ]
        session.add_all(default_users)
        session.commit()
