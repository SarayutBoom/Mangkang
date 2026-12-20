from contextlib import asynccontextmanager
from typing import Annotated
from urllib.parse import quote

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from sqlmodel import SQLModel, Session, select

from auth import (
    ROLE_LABELS,
    create_access_token,
    decode_access_token,
    hash_password,
    seed_initial_users,
    serialize_user,
    verify_password,
)
from dashboard_service import (
    build_dashboard_payload,
    load_monthly_targets,
    save_monthly_targets,
)
from database import (
    Customer,
    Document,
    DocumentItem,
    Product,
    StockMovement,
    User,
    create_db_and_tables,
    engine,
    get_session,
    get_utc_now,
)
from document_service import (
    SUPERSEDED_DOC_STATUS,
    calculate_vat_breakdown,
    parse_iso_date,
    seed_initial_documents,
    serialize_document,
)
from reports_service import (
    build_reports_payload,
    build_stock_ledger_response,
    generate_report_csv,
)
from warehouse_service import (
    seed_initial_monthly_stock_balances,
    seed_initial_products,
    seed_initial_stock_movements,
    serialize_product,
    serialize_stock_movement,
    sync_monthly_stock_balance,
)


# ==============================================================================
# Pydantic / SQLModel Schemas สำหรับรับ-ส่งข้อมูล API
# ==============================================================================
class LoginRequest(SQLModel):
    email: str
    password: str


class LoginResponse(SQLModel):
    access_token: str
    token_type: str = "bearer"
    user: dict


class UserCreateRequest(SQLModel):
    name: str
    email: str
    password: str
    role: str = "Sales"


class UserUpdateRequest(SQLModel):
    name: str
    email: str
    role: str
    password: str | None = None


VALID_VAT_CONDITIONS = {"vat_out", "vat_in", "no_vat"}
VALID_CUSTOMER_TYPES = {"นิติบุคคล", "ราชการ", "บุคคลธรรมดา"}


class CustomerUpsertRequest(SQLModel):
    company_name: str
    customer_type: str = "นิติบุคคล"
    tax_id: str
    vat_condition: str = "vat_out"
    contact_person: str | None = None
    phone: str
    address: str | None = None
    credit_term_days: int = 30


class ProductCreateRequest(SQLModel):
    product_name: str
    category: str = "กระดาษสำนักงาน"
    unit: str = "แพ็ค"
    unit_price: float = 0.0
    stock_qty: int = 0
    min_reorder_qty: int = 10


class StockInRequest(SQLModel):
    quantity: int
    checker_name: str
    note: str


class StockAdjustRequest(SQLModel):
    adjust_mode: str  # "subtract" | "add" | "exact"
    quantity: int
    checker_name: str
    reason: str


class StockClaimRequest(SQLModel):
    claim_mode: str  # "restock" | "damaged"
    quantity: int
    checker_name: str
    reason: str


class DocumentLineItemInput(SQLModel):
    sku_id: str
    quantity: int


class DocumentCreateRequest(SQLModel):
    doc_type_code: str  # "QT" | "INV"
    customer_id: str
    issue_date: str | None = None  # YYYY-MM-DD
    flow_condition: str = "pay_first"  # "pay_first" | "ship_first"
    items: list[DocumentLineItemInput]


class DocumentAdvanceRequest(SQLModel):
    target_type_code: str  # "INV" | "RE" | "DO"
    flow_condition: str | None = None
    issue_date: str | None = None  # YYYY-MM-DD


class DocumentVoidRequest(SQLModel):
    reason: str


class MonthlyTargetUpdateRequest(SQLModel):
    year: str  # "2024" | "2025" | "2026"
    targets: dict[str, float]
    note: str = ""


def serialize_customer(customer: Customer) -> dict:
    """แปลงข้อมูล Customer จากตาราง customers ใน database.py ให้พร้อมใช้งานกับ Frontend"""
    return {
        "id": customer.customer_id,
        "customer_id": customer.customer_id,
        "name": customer.company_name,
        "company_name": customer.company_name,
        "type": customer.customer_type,
        "customer_type": customer.customer_type,
        "taxId": customer.tax_id,
        "tax_id": customer.tax_id,
        "vatCondition": customer.vat_condition,
        "vat_condition": customer.vat_condition,
        "contactPerson": customer.contact_person or "",
        "contact_person": customer.contact_person or "",
        "contact": customer.phone,
        "phone": customer.phone,
        "address": customer.address or "",
        "creditTerm": customer.credit_term_days,
        "credit_term_days": customer.credit_term_days,
    }


def seed_initial_customers():
    """เพิ่มข้อมูลลูกค้าตั้งต้น 16 รายการ (ตาม Mockup) ลงตาราง customers อัตโนมัติหากตารางยังว่าง"""
    with Session(engine) as session:
        existing = session.exec(select(Customer)).first()
        if existing:
            return

        default_customers = [
            Customer(
                customer_id="CUST-001",
                company_name="บจก. ภูเก็ตพัฒนา พร็อพเพอร์ตี้",
                customer_type="นิติบุคคล",
                vat_condition="vat_out",
                contact_person="คุณวิภาดา",
                phone="076-211-456",
                tax_id="0835560001234",
                address="88/9 ถ.เทพกระษัตรี อ.เมือง จ.ภูเก็ต",
                credit_term_days=30,
            ),
            Customer(
                customer_id="CUST-002",
                company_name="โรงเรียนเทศบาลเกาะสิเหร่",
                customer_type="ราชการ",
                vat_condition="vat_in",
                contact_person="อ.สมชาย",
                phone="076-398-654",
                tax_id="0994000165432",
                address="124 หมู่ 1 ต.รัษฎา อ.เมือง จ.ภูเก็ต",
                credit_term_days=45,
            ),
            Customer(
                customer_id="CUST-003",
                company_name="โรงแรมโรสวูด ภูเก็ต",
                customer_type="นิติบุคคล",
                vat_condition="vat_out",
                contact_person="คุณอารยา",
                phone="076-356-888",
                tax_id="0105559098765",
                address="88/28 ถ.หมื่นเงิน ต.ป่าตอง จ.ภูเก็ต",
                credit_term_days=30,
            ),
            Customer(
                customer_id="CUST-004",
                company_name="คลินิกทันตกรรม สไมล์พลัส",
                customer_type="นิติบุคคล",
                vat_condition="no_vat",
                contact_person="ทพญ.ปิยะนุช",
                phone="081-892-4411",
                tax_id="0835562004512",
                address="45/12 ถ.เจ้าฟ้าตะวันตก อ.เมือง จ.ภูเก็ต",
                credit_term_days=15,
            ),
            Customer(
                customer_id="CUST-005",
                company_name="โรงเรียนสตรีภูเก็ต (ฝ่ายพัสดุ)",
                customer_type="ราชการ",
                vat_condition="vat_in",
                contact_person="อ.กัลยา",
                phone="076-211-034",
                tax_id="0994000188712",
                address="51 ถ.ดำรง ต.ตลาดใหญ่ อ.เมือง จ.ภูเก็ต",
                credit_term_days=45,
            ),
            Customer(
                customer_id="CUST-006",
                company_name="บจก. อันดามัน มารีน ทัวร์",
                customer_type="นิติบุคคล",
                vat_condition="vat_out",
                contact_person="คุณพงศ์ศักดิ์",
                phone="076-381-229",
                tax_id="0835559007741",
                address="19/4 ถ.วิชิตสงคราม อ.กะทู้ จ.ภูเก็ต",
                credit_term_days=30,
            ),
            Customer(
                customer_id="CUST-007",
                company_name="โรงพยาบาลสิริโรจน์ ภูเก็ต",
                customer_type="นิติบุคคล",
                vat_condition="vat_out",
                contact_person="คุณนันทนา",
                phone="076-361-888",
                tax_id="0105537012398",
                address="44 ถ.เฉลิมพระเกียรติ ร.9 อ.เมือง จ.ภูเก็ต",
                credit_term_days=30,
            ),
            Customer(
                customer_id="CUST-008",
                company_name="สำนักงานบัญชี พีเค แอคเคาท์ติ้ง",
                customer_type="นิติบุคคล",
                vat_condition="vat_in",
                contact_person="คุณสุรีย์พร",
                phone="089-724-5510",
                tax_id="0835561003321",
                address="72/5 ถ.พังงา ต.ตลาดใหญ่ อ.เมือง จ.ภูเก็ต",
                credit_term_days=15,
            ),
            Customer(
                customer_id="CUST-009",
                company_name="วิทยาลัยอาชีวศึกษาภูเก็ต",
                customer_type="ราชการ",
                vat_condition="no_vat",
                contact_person="อ.ธีรพงศ์",
                phone="076-214-815",
                tax_id="0994000155209",
                address="312 ถ.ภูเก็ต ต.ตลาดใหญ่ อ.เมือง จ.ภูเก็ต",
                credit_term_days=45,
            ),
            Customer(
                customer_id="CUST-010",
                company_name="โรงแรมกะตะธานี บีช รีสอร์ท",
                customer_type="นิติบุคคล",
                vat_condition="vat_out",
                contact_person="คุณชลธิชา",
                phone="076-318-350",
                tax_id="0835535001122",
                address="14 ถ.กะตะน้อย ต.กะรน อ.เมือง จ.ภูเก็ต",
                credit_term_days=30,
            ),
            Customer(
                customer_id="CUST-011",
                company_name="หจก. เจริญกิจ ก่อสร้างภูเก็ต",
                customer_type="นิติบุคคล",
                vat_condition="vat_out",
                contact_person="คุณสมเกียรติ",
                phone="076-240-911",
                tax_id="0833548002156",
                address="108 หมู่ 5 ต.ศรีสุนทร อ.ถลาง จ.ภูเก็ต",
                credit_term_days=30,
            ),
            Customer(
                customer_id="CUST-012",
                company_name="ร้านถ่ายเอกสาร เอพลัส ก๊อปปี้เซ็นเตอร์",
                customer_type="บุคคลธรรมดา",
                vat_condition="no_vat",
                contact_person="คุณเอกชัย",
                phone="086-471-3390",
                tax_id="3830100458912",
                address="หน้า ม.ราชภัฏภูเก็ต ต.รัษฎา อ.เมือง จ.ภูเก็ต",
                credit_term_days=15,
            ),
            Customer(
                customer_id="CUST-013",
                company_name="องค์การบริหารส่วนตำบลเชิงทะเล",
                customer_type="ราชการ",
                vat_condition="vat_in",
                contact_person="คุณรัตนา",
                phone="076-325-199",
                tax_id="0994000199345",
                address="155 หมู่ 1 ต.เชิงทะเล อ.ถลาง จ.ภูเก็ต",
                credit_term_days=45,
            ),
            Customer(
                customer_id="CUST-014",
                company_name="บจก. ภูเก็ต สมาร์ท โลจิสติกส์",
                customer_type="นิติบุคคล",
                vat_condition="vat_out",
                contact_person="คุณธนากร",
                phone="076-510-442",
                tax_id="0835563008814",
                address="99/14 ถ.บายพาส ต.รัษฎา อ.เมือง จ.ภูเก็ต",
                credit_term_days=30,
            ),
            Customer(
                customer_id="CUST-015",
                company_name="โรงเรียนขจรเกียรติศึกษา",
                customer_type="นิติบุคคล",
                vat_condition="vat_in",
                contact_person="คุณพิมพ์ชนก",
                phone="076-355-777",
                tax_id="0835549004410",
                address="199 หมู่ 4 ถ.พระภูเก็ตแก้ว อ.กะทู้ จ.ภูเก็ต",
                credit_term_days=30,
            ),
            Customer(
                customer_id="CUST-016",
                company_name="ศูนย์กวดวิชา อันดามัน ติวเตอร์",
                customer_type="บุคคลธรรมดา",
                vat_condition="no_vat",
                contact_person="ครูแพรว",
                phone="084-119-8877",
                tax_id="1839900245118",
                address="22/3 ถ.ดีบุก ต.ตลาดเหนือ อ.เมือง จ.ภูเก็ต",
                credit_term_days=15,
            ),
        ]
        session.add_all(default_customers)
        session.commit()


# ทำงานอัตโนมัติตอนเริ่มรันเซิร์ฟเวอร์: สร้างตารางทั้ง 6 และเพิ่มข้อมูลตั้งต้นตามลำดับ Foreign Key (รองรับ PostgreSQL 17)
@asynccontextmanager
async def lifespan(app: FastAPI):
    create_db_and_tables()
    seed_initial_users()
    seed_initial_customers()
    seed_initial_products()
    seed_initial_documents()
    seed_initial_stock_movements()
    seed_initial_monthly_stock_balances()
    yield


app = FastAPI(
    title="Mangkang Flow API",
    description="Backend API ระบบจัดการสต็อกและเอกสารธุรกิจเครื่องเขียน (FastAPI + SQLModel)",
    version="1.0.0",
    lifespan=lifespan,
)

# เปิด CORS รองรับทั้งโหมดปกติ (Port 9000 / 3000 / 8000), โหมดรันคู่ขนานแยก Docker (Port 9100 / 3100 / 8100) และพอร์ต localhost ทุกพอร์ต
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:9000",
        "http://127.0.0.1:9000",
        "http://localhost:9100",
        "http://127.0.0.1:9100",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3100",
        "http://127.0.0.1:3100",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
    ],
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

SessionDep = Annotated[Session, Depends(get_session)]


# ==============================================================================
# Dependencies ตรวจสอบตัวตนและสิทธิ์ RBAC จาก JWT Token
# ==============================================================================
def get_current_user(
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
) -> User:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="ไม่พบ Token สำหรับยืนยันตัวตน")

    token = authorization.removeprefix("Bearer ").strip()
    decoded = decode_access_token(token)
    if not decoded:
        raise HTTPException(
            status_code=401, detail="เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่"
        )

    user = session.get(User, decoded.get("sub"))
    if not user or user.status != "ACTIVE":
        raise HTTPException(
            status_code=403, detail="ไม่พบบัญชีผู้ใช้หรือบัญชีถูกระงับสิทธิ์"
        )
    return user


def require_admin_user(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    if current_user.role != "Admin":
        raise HTTPException(
            status_code=403,
            detail="เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์จัดการบัญชีผู้ใช้งาน",
        )
    return current_user


def require_sales_or_admin_user(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    if current_user.role not in ("Admin", "Sales"):
        raise HTTPException(
            status_code=403,
            detail="เฉพาะฝ่ายขาย (Sales) และผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์เพิ่มหรือแก้ไขข้อมูลลูกค้า",
        )
    return current_user


def require_warehouse_or_admin_user(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    if current_user.role not in ("Admin", "Warehouse"):
        raise HTTPException(
            status_code=403,
            detail="เฉพาะฝ่ายคลังสินค้า (Warehouse) และผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์จัดการสต็อกสินค้า",
        )
    return current_user


def require_executive_or_admin_user(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    if current_user.role not in ("Admin", "Executive"):
        raise HTTPException(
            status_code=403,
            detail="เฉพาะผู้บริหาร (Executive) และผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์กำหนดเป้าหมายยอดขาย",
        )
    return current_user


CurrentUserDep = Annotated[User, Depends(get_current_user)]
AdminUserDep = Annotated[User, Depends(require_admin_user)]
SalesOrAdminDep = Annotated[User, Depends(require_sales_or_admin_user)]
WarehouseOrAdminDep = Annotated[User, Depends(require_warehouse_or_admin_user)]
ExecutiveOrAdminDep = Annotated[User, Depends(require_executive_or_admin_user)]


@app.get("/")
def read_root():
    return {
        "project": "Mangkang Flow Backend",
        "status": "running",
        "docs_url": "/docs",
    }


# ==============================================================================
# 1. ระบบเข้าสู่ระบบ (Authentication API - UC01)
# ==============================================================================
@app.post("/api/auth/login", response_model=LoginResponse)
def login(payload: LoginRequest, session: SessionDep):
    email_clean = payload.email.strip().lower()
    statement = select(User).where(User.email == email_clean)
    user = session.exec(statement).first()

    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=401,
            detail="อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง",
        )

    if user.status != "ACTIVE":
        raise HTTPException(
            status_code=403,
            detail="บัญชีผู้ใช้งานนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ (Admin)",
        )

    token = create_access_token(user)
    return LoginResponse(
        access_token=token,
        user=serialize_user(user),
    )


@app.get("/api/auth/me")
def get_current_user_profile(current_user: CurrentUserDep):
    return {"user": serialize_user(current_user)}


# ==============================================================================
# 2. ระบบจัดการผู้ใช้งานระบบ (User Management API - UC02)
# เชื่อมโดยตรงกับตาราง users ใน database.py และมีผลกับปุ่ม Login ทันที
# ==============================================================================
def _generate_next_user_id(session: Session) -> str:
    all_users = session.exec(select(User)).all()
    max_num = 0
    for u in all_users:
        if u.user_id.startswith("U-"):
            suffix = u.user_id.removeprefix("U-")
            if suffix.isdigit():
                max_num = max(max_num, int(suffix))
    return f"U-{max_num + 1:03d}"


@app.get("/api/users")
def list_users(session: SessionDep, _admin: AdminUserDep):
    users = session.exec(select(User).order_by(User.user_id)).all()
    return [serialize_user(u) for u in users]


@app.post("/api/users")
def create_user(payload: UserCreateRequest, session: SessionDep, _admin: AdminUserDep):
    name_clean = payload.name.strip()
    email_clean = payload.email.strip().lower()
    password_clean = payload.password.strip()

    if not name_clean or not email_clean:
        raise HTTPException(status_code=400, detail="กรุณากรอกชื่อและอีเมลให้ครบถ้วน")
    if len(password_clean) < 4:
        raise HTTPException(status_code=400, detail="กรุณาตั้งรหัสผ่านอย่างน้อย 4 ตัวอักษร")
    if payload.role not in ROLE_LABELS:
        raise HTTPException(status_code=400, detail="สิทธิ์การใช้งานไม่ถูกต้อง")

    dup = session.exec(select(User).where(User.email == email_clean)).first()
    if dup:
        raise HTTPException(status_code=400, detail="อีเมลนี้มีผู้ใช้งานอยู่ในระบบแล้ว")

    new_user = User(
        user_id=_generate_next_user_id(session),
        full_name=name_clean,
        email=email_clean,
        password_hash=hash_password(password_clean),
        role=payload.role,
        status="ACTIVE",
    )
    session.add(new_user)
    session.commit()
    session.refresh(new_user)
    return serialize_user(new_user)


@app.put("/api/users/{user_id}")
def update_user(
    user_id: str,
    payload: UserUpdateRequest,
    session: SessionDep,
    admin_user: AdminUserDep,
):
    target_user = session.get(User, user_id)
    if not target_user:
        raise HTTPException(status_code=404, detail="ไม่พบบัญชีผู้ใช้งานในระบบ")

    name_clean = payload.name.strip()
    email_clean = payload.email.strip().lower()
    if not name_clean or not email_clean:
        raise HTTPException(status_code=400, detail="กรุณากรอกชื่อและอีเมลให้ครบถ้วน")
    if payload.role not in ROLE_LABELS:
        raise HTTPException(status_code=400, detail="สิทธิ์การใช้งานไม่ถูกต้อง")

    if user_id == admin_user.user_id and payload.role != "Admin":
        raise HTTPException(
            status_code=400,
            detail="ไม่สามารถเปลี่ยนสิทธิ์บัญชีผู้ดูแลระบบของตนเองที่กำลังใช้งานอยู่ได้",
        )

    dup = session.exec(
        select(User).where(User.email == email_clean, User.user_id != user_id)
    ).first()
    if dup:
        raise HTTPException(status_code=400, detail="อีเมลนี้ถูกใช้งานโดยบัญชีอื่นแล้ว")

    target_user.full_name = name_clean
    target_user.email = email_clean
    target_user.role = payload.role

    if payload.password and payload.password.strip():
        if len(payload.password.strip()) < 4:
            raise HTTPException(status_code=400, detail="รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร")
        target_user.password_hash = hash_password(payload.password.strip())

    session.add(target_user)
    session.commit()
    session.refresh(target_user)
    return serialize_user(target_user)


@app.patch("/api/users/{user_id}/toggle-status")
def toggle_user_status(
    user_id: str,
    session: SessionDep,
    admin_user: AdminUserDep,
):
    target_user = session.get(User, user_id)
    if not target_user:
        raise HTTPException(status_code=404, detail="ไม่พบบัญชีผู้ใช้งานในระบบ")

    if user_id == admin_user.user_id:
        raise HTTPException(
            status_code=400,
            detail="ไม่สามารถระงับบัญชีของตนเองที่กำลังล็อกอินใช้งานอยู่ได้",
        )

    target_user.status = "SUSPENDED" if target_user.status == "ACTIVE" else "ACTIVE"
    session.add(target_user)
    session.commit()
    session.refresh(target_user)
    return serialize_user(target_user)


# ==============================================================================
# 3. ระบบจัดการข้อมูลลูกค้า (Customer Management API - UC03)
# เชื่อมโดยตรงกับตาราง customers ใน database.py (พร้อมกฎ VAT Snapshot สำหรับเอกสาร)
# ==============================================================================
def _generate_next_customer_id(session: Session) -> str:
    all_customers = session.exec(select(Customer)).all()
    max_num = 0
    for c in all_customers:
        if c.customer_id.startswith("CUST-"):
            suffix = c.customer_id.removeprefix("CUST-")
            if suffix.isdigit():
                max_num = max(max_num, int(suffix))
    return f"CUST-{max_num + 1:03d}"


def _validate_customer_payload(payload: CustomerUpsertRequest) -> dict:
    company_clean = payload.company_name.strip()
    tax_id_clean = payload.tax_id.strip()
    phone_clean = payload.phone.strip()
    contact_person_clean = (payload.contact_person or "").strip() or None
    address_clean = (payload.address or "").strip() or None
    customer_type_clean = payload.customer_type.strip() or "นิติบุคคล"

    if not company_clean:
        raise HTTPException(status_code=400, detail="กรุณาระบุชื่อบริษัทหรือหน่วยงานของลูกค้า")
    if not tax_id_clean:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขประจำตัวผู้เสียภาษี")
    if len(tax_id_clean) > 13:
        raise HTTPException(
            status_code=400,
            detail="เลขประจำตัวผู้เสียภาษีต้องมีความยาวไม่เกิน 13 หลัก (ตามโครงสร้างฐานข้อมูล)",
        )
    if not phone_clean:
        raise HTTPException(status_code=400, detail="กรุณาระบุเบอร์โทรศัพท์ติดต่อ")
    if payload.vat_condition not in VALID_VAT_CONDITIONS:
        raise HTTPException(
            status_code=400,
            detail="รูปแบบภาษี (vat_condition) ไม่ถูกต้อง ต้องเป็น vat_out, vat_in หรือ no_vat",
        )
    if customer_type_clean not in VALID_CUSTOMER_TYPES:
        customer_type_clean = "นิติบุคคล"
    if payload.credit_term_days < 0:
        raise HTTPException(status_code=400, detail="จำนวนวันเครดิตเทอมต้องไม่ติดลบ")

    return {
        "company_name": company_clean,
        "customer_type": customer_type_clean,
        "tax_id": tax_id_clean,
        "vat_condition": payload.vat_condition,
        "contact_person": contact_person_clean,
        "phone": phone_clean,
        "address": address_clean,
        "credit_term_days": payload.credit_term_days,
    }


@app.get("/api/customers")
def list_customers(
    session: SessionDep,
    _current_user: CurrentUserDep,
    page: int | None = None,
    page_size: int = 15,
    vat_condition: str = "ALL",
    customer_type: str = "ALL",
    search: str = "",
):
    customers = session.exec(select(Customer).order_by(Customer.customer_id)).all()
    serialized_all = [serialize_customer(c) for c in customers]
    if page is None:
        return serialized_all

    q = search.strip().lower()
    filtered = [
        c
        for c in serialized_all
        if (vat_condition == "ALL" or c["vatCondition"] == vat_condition)
        and (customer_type == "ALL" or c["type"] == customer_type)
        and (
            not q
            or q in c["name"].lower()
            or q in c["id"].lower()
            or q in (c["taxId"] or "").lower()
            or q in (c["contact"] or "").lower()
            or q in (c["phone"] or "").lower()
        )
    ]
    total = len(filtered)
    safe_ps = max(1, min(page_size, 100))
    total_pages = max(1, (total + safe_ps - 1) // safe_ps)
    safe_page = max(1, min(page, total_pages))
    start = (safe_page - 1) * safe_ps
    return {
        "items": filtered[start : start + safe_ps],
        "total": total,
        "page": safe_page,
        "page_size": safe_ps,
        "total_pages": total_pages,
        "totalAll": len(serialized_all),
    }


@app.post("/api/customers")
def create_customer_api(
    payload: CustomerUpsertRequest,
    session: SessionDep,
    _actor: SalesOrAdminDep,
):
    cleaned = _validate_customer_payload(payload)

    dup_tax = session.exec(
        select(Customer).where(Customer.tax_id == cleaned["tax_id"])
    ).first()
    if dup_tax:
        raise HTTPException(
            status_code=400,
            detail=f"เลขผู้เสียภาษี {cleaned['tax_id']} มีอยู่ในระบบแล้ว ({dup_tax.company_name})",
        )

    new_customer = Customer(
        customer_id=_generate_next_customer_id(session),
        **cleaned,
    )
    session.add(new_customer)
    session.commit()
    session.refresh(new_customer)
    return serialize_customer(new_customer)


@app.put("/api/customers/{customer_id}")
def update_customer_api(
    customer_id: str,
    payload: CustomerUpsertRequest,
    session: SessionDep,
    _actor: SalesOrAdminDep,
):
    target_customer = session.get(Customer, customer_id)
    if not target_customer:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลลูกค้ารายนี้ในระบบ")

    cleaned = _validate_customer_payload(payload)

    dup_tax = session.exec(
        select(Customer).where(
            Customer.tax_id == cleaned["tax_id"],
            Customer.customer_id != customer_id,
        )
    ).first()
    if dup_tax:
        raise HTTPException(
            status_code=400,
            detail=f"เลขผู้เสียภาษี {cleaned['tax_id']} ซ้ำกับลูกค้ารายอื่น ({dup_tax.company_name})",
        )

    for field_name, field_val in cleaned.items():
        setattr(target_customer, field_name, field_val)
    session.add(target_customer)

    # กฎ VAT Snapshot: อัปเดต VAT เฉพาะใบเสนอราคา (workflow_step == 1) ที่ยัง "รอการตัดสินใจ"
    # ส่วนเอกสารที่ยืนยันแล้ว (Step 2-4 เช่น ใบแจ้งหนี้/ใบเสร็จ/ใบส่งของ) จะคงค่า VAT เดิมไว้ไม่เปลี่ยนย้อนหลัง
    pending_quotes = session.exec(
        select(Document).where(
            Document.customer_id == customer_id,
            Document.workflow_step == 1,
            Document.status == "รอการตัดสินใจ",
        )
    ).all()
    for qt in pending_quotes:
        old_cond = qt.vat_condition
        # คำนวณยอดรวมสินค้าตั้งต้นก่อนปรับ VAT ใหม่
        raw_sum = qt.grand_total if old_cond in ("vat_in", "no_vat") else qt.subtotal
        new_cond = cleaned["vat_condition"]
        if new_cond == "vat_out":
            subtotal = round(raw_sum, 2)
            vat_amount = round(raw_sum * 0.07, 2)
            grand_total = round(subtotal + vat_amount, 2)
        elif new_cond == "vat_in":
            subtotal = round(raw_sum / 1.07, 2)
            vat_amount = round(raw_sum - subtotal, 2)
            grand_total = round(raw_sum, 2)
        else:
            subtotal = round(raw_sum, 2)
            vat_amount = 0.0
            grand_total = round(raw_sum, 2)

        qt.vat_condition = new_cond
        qt.subtotal = subtotal
        qt.vat_amount = vat_amount
        qt.grand_total = grand_total
        session.add(qt)

    session.commit()
    session.refresh(target_customer)
    return serialize_customer(target_customer)


# ==============================================================================
# 4. ระบบคลังสินค้าและประวัติเช็คสต็อก (Warehouse & Stock Movement API - UC04)
# เชื่อมโดยตรงกับตาราง products และ stock_movements ใน database.py
# ==============================================================================
def _generate_next_sku_id(session: Session) -> str:
    all_products = session.exec(select(Product)).all()
    max_num = max(len(all_products), 18)
    for p in all_products:
        if p.sku_id.startswith("SKU-E"):
            suffix = p.sku_id.removeprefix("SKU-E")
            if suffix.isdigit():
                max_num = max(max_num, int(suffix))
    candidate_num = max_num + 1
    while session.get(Product, f"SKU-E{candidate_num:02d}") is not None:
        candidate_num += 1
    return f"SKU-E{candidate_num:02d}"


@app.get("/api/products")
def list_products(
    session: SessionDep,
    _current_user: CurrentUserDep,
    page: int | None = None,
    page_size: int = 15,
    status: str = "ALL",
    category: str = "ALL",
    date: str = "ALL",
    search: str = "",
):
    products = session.exec(select(Product).order_by(Product.sku_id)).all()
    serialized_all = [serialize_product(p) for p in products]
    if page is None:
        return serialized_all

    q = search.strip().lower()
    low_stock_count = sum(1 for p in serialized_all if p["stock"] <= p["min"])
    categories = sorted({p["category"] for p in serialized_all if p["category"]})
    stock_dates = list(dict.fromkeys(p["updatedDate"] for p in serialized_all if p["updatedDate"]))

    filtered = [
        p
        for p in serialized_all
        if (status != "LOW_ONLY" or p["stock"] <= p["min"])
        and (category == "ALL" or p["category"] == category)
        and (date == "ALL" or p["updatedDate"] == date)
        and (
            not q
            or q in p["id"].lower()
            or q in p["name"].lower()
            or q in (p["category"] or "").lower()
        )
    ]
    total = len(filtered)
    safe_ps = max(1, min(page_size, 100))
    total_pages = max(1, (total + safe_ps - 1) // safe_ps)
    safe_page = max(1, min(page, total_pages))
    start = (safe_page - 1) * safe_ps
    total_inventory_val = round(sum(p["stock"] * p["price"] for p in filtered), 2)
    return {
        "items": filtered[start : start + safe_ps],
        "total": total,
        "page": safe_page,
        "page_size": safe_ps,
        "total_pages": total_pages,
        "totalProducts": len(serialized_all),
        "lowStockCount": low_stock_count,
        "totalInventoryValue": total_inventory_val,
        "categories": categories,
        "stockDates": stock_dates,
    }


@app.get("/api/stock-movements")
def list_stock_movements(
    session: SessionDep,
    _current_user: CurrentUserDep,
    page: int | None = None,
    page_size: int = 15,
    log_type: str = "ALL",
    year: str = "ALL",
    month: str = "ALL",
    date: str = "ALL",
    search: str = "",
):
    products_map = {
        p.sku_id: p.product_name for p in session.exec(select(Product)).all()
    }
    movements = session.exec(
        select(StockMovement).order_by(
            StockMovement.created_at.desc(),
            StockMovement.log_id.desc(),
        )
    ).all()
    serialized_all = [
        serialize_stock_movement(m, products_map.get(m.sku_id, m.sku_id))
        for m in movements
    ]
    if page is None:
        return serialized_all

    q = search.strip().lower()
    raw_dates = list(dict.fromkeys(m["date"] for m in serialized_all if m["date"]))
    raw_months = list(dict.fromkeys(m["month"] for m in serialized_all if m["month"]))
    avail_years = sorted(
        {"2026", "2025", "2024"}
        | {
            d.strip().split()[-1]
            for d in raw_dates
            if d and d.strip().split()[-1].isdigit()
        },
        reverse=True,
    )
    avail_months = [m for m in raw_months if year == "ALL" or year in m]
    avail_dates = [
        d
        for d in raw_dates
        if (year == "ALL" or year in d) and (month == "ALL" or month in d)
    ]

    filtered = []
    for lg in serialized_all:
        if year != "ALL" and year not in (lg["date"] or ""):
            continue
        if month != "ALL" and lg["month"] != month and month not in (lg["date"] or ""):
            continue
        if date != "ALL" and lg["date"] != date:
            continue
        mv_type = lg.get("movement_type") or ""
        if log_type == "IN" and not (
            mv_type == "STOCK_IN" if mv_type else (lg["qty"] > 0 and "คืน" not in lg["type"])
        ):
            continue
        if log_type == "OUT" and not (
            mv_type == "STOCK_OUT" if mv_type else lg["qty"] < 0
        ):
            continue
        if log_type == "VOID" and not (
            mv_type == "VOID_RETURN" if mv_type else "คืน" in lg["type"]
        ):
            continue
        if log_type == "ADJUST" and mv_type not in (
            "ADJUST_ADD",
            "ADJUST_SUBTRACT",
            "CLAIM_RESTOCK",
            "CLAIM_DAMAGED",
        ):
            continue
        if q and not (
            q in (lg["sku"] or "").lower()
            or q in (lg["productName"] or "").lower()
            or q in (lg["note"] or "").lower()
            or q in (lg["actor"] or "").lower()
            or q in (lg["ref"] or "").lower()
        ):
            continue
        filtered.append(lg)

    total = len(filtered)
    safe_ps = max(1, min(page_size, 100))
    total_pages = max(1, (total + safe_ps - 1) // safe_ps)
    safe_page = max(1, min(page, total_pages))
    start = (safe_page - 1) * safe_ps
    total_in_qty = sum(lg["qty"] for lg in filtered if lg["qty"] > 0)
    total_out_qty = sum(abs(lg["qty"]) for lg in filtered if lg["qty"] < 0)
    return {
        "items": filtered[start : start + safe_ps],
        "total": total,
        "page": safe_page,
        "page_size": safe_ps,
        "total_pages": total_pages,
        "totalAll": len(serialized_all),
        "totalInQty": total_in_qty,
        "totalOutQty": total_out_qty,
        "availableYears": avail_years,
        "availableMonths": avail_months,
        "availableDates": avail_dates,
    }


@app.post("/api/products")
def create_product_api(
    payload: ProductCreateRequest,
    session: SessionDep,
    actor: WarehouseOrAdminDep,
):
    name_clean = payload.product_name.strip()
    category_clean = payload.category.strip() or "กระดาษสำนักงาน"
    unit_clean = payload.unit.strip() or "แพ็ค"

    if not name_clean:
        raise HTTPException(status_code=400, detail="กรุณาระบุชื่อสินค้า")
    if payload.unit_price <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุราคาขายต่อหน่วยมากกว่า 0 บาท")
    if payload.stock_qty < 0:
        raise HTTPException(status_code=400, detail="จำนวนสต็อกเริ่มต้นต้องไม่ติดลบ")
    if payload.min_reorder_qty < 0:
        raise HTTPException(status_code=400, detail="จุดสั่งซื้อขั้นต่ำต้องไม่ติดลบ")

    new_sku = _generate_next_sku_id(session)
    now_utc = get_utc_now()
    new_product = Product(
        sku_id=new_sku,
        product_name=name_clean,
        category=category_clean,
        unit=unit_clean,
        unit_price=round(float(payload.unit_price), 2),
        stock_qty=payload.stock_qty,
        min_reorder_qty=payload.min_reorder_qty,
        damaged_qty=0,
        updated_at=now_utc,
    )
    session.add(new_product)

    initial_movement = None
    if payload.stock_qty > 0:
        initial_movement = StockMovement(
            sku_id=new_sku,
            movement_type="STOCK_IN",
            change_qty=payload.stock_qty,
            ref_doc_id=None,
            checker_name=actor.full_name,
            performed_by=actor.user_id,
            note=f"รับเข้าสต็อกเริ่มต้นเมื่อสร้างรหัสสินค้าใหม่ ({new_sku})",
            created_at=now_utc,
        )
        session.add(initial_movement)

    session.flush()
    sync_monthly_stock_balance(session, new_sku, now_utc)
    session.commit()
    session.refresh(new_product)
    if initial_movement:
        session.refresh(initial_movement)

    return {
        "product": serialize_product(new_product),
        "movement": (
            serialize_stock_movement(initial_movement, new_product.product_name)
            if initial_movement
            else None
        ),
    }


@app.post("/api/products/{sku_id}/stock-in")
def stock_in_product_api(
    sku_id: str,
    payload: StockInRequest,
    session: SessionDep,
    actor: WarehouseOrAdminDep,
):
    product = session.get(Product, sku_id)
    if not product:
        raise HTTPException(status_code=404, detail="ไม่พบรหัสสินค้า (SKU) นี้ในระบบ")

    checker_clean = payload.checker_name.strip()
    note_clean = payload.note.strip()
    if payload.quantity <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุจำนวนสินค้าที่รับเข้าอย่างน้อย 1 หน่วย")
    if not checker_clean or not note_clean:
        raise HTTPException(
            status_code=400,
            detail="กรุณากรอกชื่อผู้ตรวจเช็คสต็อกและหมายเหตุ/แหล่งที่มาให้ครบถ้วน",
        )

    now_utc = get_utc_now()
    product.stock_qty += payload.quantity
    product.updated_at = now_utc
    session.add(product)

    movement = StockMovement(
        sku_id=product.sku_id,
        movement_type="STOCK_IN",
        change_qty=payload.quantity,
        ref_doc_id=None,
        checker_name=checker_clean,
        performed_by=actor.user_id,
        note=note_clean,
        created_at=now_utc,
    )
    session.add(movement)
    session.flush()
    sync_monthly_stock_balance(session, product.sku_id, now_utc)
    session.commit()
    session.refresh(product)
    session.refresh(movement)

    return {
        "product": serialize_product(product),
        "movement": serialize_stock_movement(movement, product.product_name),
    }


@app.post("/api/products/{sku_id}/adjust")
def adjust_product_stock_api(
    sku_id: str,
    payload: StockAdjustRequest,
    session: SessionDep,
    actor: WarehouseOrAdminDep,
):
    product = session.get(Product, sku_id)
    if not product:
        raise HTTPException(status_code=404, detail="ไม่พบรหัสสินค้า (SKU) นี้ในระบบ")

    checker_clean = payload.checker_name.strip()
    reason_clean = payload.reason.strip()
    if not checker_clean or not reason_clean:
        raise HTTPException(
            status_code=400,
            detail="กรุณากรอกสาเหตุการแก้ไขสต็อกและระบุชื่อผู้ตรวจเช็คสต็อกให้ครบถ้วน",
        )

    if payload.adjust_mode == "add":
        if payload.quantity <= 0:
            raise HTTPException(status_code=400, detail="กรุณาระบุจำนวนที่ต้องการบวกเพิ่มอย่างน้อย 1 หน่วย")
        change_qty = payload.quantity
        new_stock = product.stock_qty + payload.quantity
    elif payload.adjust_mode == "subtract":
        if payload.quantity <= 0:
            raise HTTPException(status_code=400, detail="กรุณาระบุจำนวนที่ต้องการปรับลดอย่างน้อย 1 หน่วย")
        if payload.quantity > product.stock_qty:
            raise HTTPException(
                status_code=400,
                detail=f"ไม่สามารถปรับลดสต็อกเกินจำนวนคงเหลือปัจจุบันได้ (คงเหลือ {product.stock_qty} {product.unit})",
            )
        change_qty = -payload.quantity
        new_stock = product.stock_qty - payload.quantity
    elif payload.adjust_mode == "exact":
        if payload.quantity < 0:
            raise HTTPException(status_code=400, detail="ยอดคงเหลือใหม่ต้องไม่ติดลบ")
        change_qty = payload.quantity - product.stock_qty
        if change_qty == 0:
            raise HTTPException(
                status_code=400,
                detail="ยอดคงเหลือใหม่เท่ากับยอดเดิมในระบบ ไม่มีการเปลี่ยนแปลง",
            )
        new_stock = payload.quantity
    else:
        raise HTTPException(status_code=400, detail="รูปแบบการแก้ไขสต็อกไม่ถูกต้อง")

    now_utc = get_utc_now()
    movement_type = "ADJUST_ADD" if change_qty > 0 else "ADJUST_SUBTRACT"

    product.stock_qty = new_stock
    product.updated_at = now_utc
    session.add(product)

    movement = StockMovement(
        sku_id=product.sku_id,
        movement_type=movement_type,
        change_qty=change_qty,
        ref_doc_id=None,
        checker_name=checker_clean,
        performed_by=actor.user_id,
        note=reason_clean,
        created_at=now_utc,
    )
    session.add(movement)
    session.flush()
    sync_monthly_stock_balance(session, product.sku_id, now_utc)
    session.commit()
    session.refresh(product)
    session.refresh(movement)

    return {
        "product": serialize_product(product),
        "movement": serialize_stock_movement(movement, product.product_name),
    }


@app.post("/api/products/{sku_id}/claim")
def record_product_claim_api(
    sku_id: str,
    payload: StockClaimRequest,
    session: SessionDep,
    actor: WarehouseOrAdminDep,
):
    product = session.get(Product, sku_id)
    if not product:
        raise HTTPException(status_code=404, detail="ไม่พบรหัสสินค้า (SKU) นี้ในระบบ")

    checker_clean = payload.checker_name.strip()
    reason_clean = payload.reason.strip()
    if payload.quantity <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุจำนวนสินค้าเคลมอย่างน้อย 1 หน่วย")
    if not checker_clean or not reason_clean:
        raise HTTPException(
            status_code=400,
            detail="กรุณากรอกเหตุผลการเคลมและระบุชื่อผู้ตรวจเช็คสต็อกให้ครบถ้วน",
        )

    now_utc = get_utc_now()
    if payload.claim_mode == "restock":
        product.stock_qty += payload.quantity
        movement_type = "CLAIM_RESTOCK"
        change_qty = payload.quantity
    elif payload.claim_mode == "damaged":
        if payload.quantity > product.stock_qty:
            raise HTTPException(
                status_code=400,
                detail=f"ไม่สามารถตัดของเสียเกินสต็อกคงเหลือได้ (คงเหลือปัจจุบัน {product.stock_qty} {product.unit})",
            )
        product.stock_qty -= payload.quantity
        product.damaged_qty += payload.quantity
        movement_type = "CLAIM_DAMAGED"
        change_qty = -payload.quantity
    else:
        raise HTTPException(status_code=400, detail="รูปแบบการจัดการเคลมไม่ถูกต้อง")

    product.updated_at = now_utc
    session.add(product)

    movement = StockMovement(
        sku_id=product.sku_id,
        movement_type=movement_type,
        change_qty=change_qty,
        ref_doc_id=None,
        checker_name=checker_clean,
        performed_by=actor.user_id,
        note=reason_clean,
        created_at=now_utc,
    )
    session.add(movement)
    session.flush()
    sync_monthly_stock_balance(session, product.sku_id, now_utc)
    session.commit()
    session.refresh(product)
    session.refresh(movement)

    return {
        "product": serialize_product(product),
        "movement": serialize_stock_movement(movement, product.product_name),
    }


# ==============================================================================
# 5. ระบบจัดการเอกสารธุรกิจ 4 ขั้นตอน (Business Document Workflow API - UC05..UC07)
# เชื่อมโดยตรงกับตาราง documents, document_items, products และ stock_movements
# ==============================================================================
def _generate_next_doc_id(session: Session, doc_type_code: str, year: int = 2026) -> str:
    prefix = f"{doc_type_code}-{year}-"
    all_docs = session.exec(
        select(Document).where(Document.doc_type_code == doc_type_code)
    ).all()
    max_num = 0
    for d in all_docs:
        if d.doc_id.startswith(prefix):
            raw_suffix = d.doc_id.removeprefix(prefix)
            digits = "".join(ch for ch in raw_suffix if ch.isdigit())
            if digits:
                max_num = max(max_num, int(digits))
    candidate_num = max_num + 1
    while session.get(Document, f"{prefix}{candidate_num:03d}") is not None:
        candidate_num += 1
    return f"{prefix}{candidate_num:03d}"


def _build_serialized_document(session: Session, doc: Document) -> dict:
    items = session.exec(
        select(DocumentItem)
        .where(DocumentItem.doc_id == doc.doc_id)
        .order_by(DocumentItem.item_id)
    ).all()
    customer = session.get(Customer, doc.customer_id)
    creator = session.get(User, doc.created_by)
    products_map = {
        p.sku_id: p for p in session.exec(select(Product)).all()
    }
    return serialize_document(
        doc=doc,
        items=list(items),
        customer=customer,
        creator_name=creator.full_name if creator else doc.created_by,
        products_map=products_map,
    )


@app.get("/api/documents")
def list_documents(
    session: SessionDep,
    _current_user: CurrentUserDep,
    page: int | None = None,
    page_size: int = 15,
    step: str = "ALL",
    month: str = "ALL",
    date: str = "ALL",
    search: str = "",
):
    active_docs = session.exec(
        select(Document)
        .where(Document.status != SUPERSEDED_DOC_STATUS)
        .order_by(Document.issue_date.desc(), Document.created_at.desc())
    ).all()

    customers_map = {
        c.customer_id: c for c in session.exec(select(Customer)).all()
    }
    users_map = {
        u.user_id: u.full_name for u in session.exec(select(User)).all()
    }
    products_map = {
        p.sku_id: p for p in session.exec(select(Product)).all()
    }

    if page is None:
        all_items = session.exec(
            select(DocumentItem).order_by(DocumentItem.item_id)
        ).all()
        items_by_doc: dict[str, list[DocumentItem]] = {}
        for it in all_items:
            items_by_doc.setdefault(it.doc_id, []).append(it)

        return [
            serialize_document(
                doc=d,
                items=items_by_doc.get(d.doc_id, []),
                customer=customers_map.get(d.customer_id),
                creator_name=users_map.get(d.created_by, d.created_by),
                products_map=products_map,
            )
            for d in active_docs
        ]

    # โหมด Server-Side Pagination + Filtering: กรองและนับจำนวนก่อน แล้วค่อยดึง DocumentItem เฉพาะเอกสารในหน้านั้น
    from document_service import format_date_to_thai_short

    q = search.strip().lower()
    tab_counts = {"ALL": len(active_docs), "QT": 0, "INV": 0, "RE": 0, "DO": 0}
    avail_months: list[str] = []
    avail_dates: list[str] = []

    filtered_docs: list[Document] = []
    for d in active_docs:
        if d.doc_type_code in tab_counts:
            tab_counts[d.doc_type_code] += 1
        d_date = format_date_to_thai_short(d.issue_date)
        d_month = " ".join(d_date.split(" ")[1:])
        if d_month and d_month not in avail_months:
            avail_months.append(d_month)
        if d_date and d_date not in avail_dates:
            avail_dates.append(d_date)

        if step != "ALL" and d.doc_type_code != step:
            continue
        if month != "ALL" and d_month != month and month not in d_date:
            continue
        if date != "ALL" and d_date != date:
            continue
        cust = customers_map.get(d.customer_id)
        cust_name = cust.company_name if cust else d.customer_id
        if q and not (
            q in d.doc_id.lower()
            or q in cust_name.lower()
            or q in (d.ref_doc_id or "").lower()
            or q in (d.status or "").lower()
        ):
            continue
        filtered_docs.append(d)

    total = len(filtered_docs)
    safe_ps = max(1, min(page_size, 100))
    total_pages = max(1, (total + safe_ps - 1) // safe_ps)
    safe_page = max(1, min(page, total_pages))
    start = (safe_page - 1) * safe_ps
    page_docs = filtered_docs[start : start + safe_ps]

    # โหลด DocumentItem เฉพาะบิลในหน้าปัจจุบันเท่านั้น (ไม่โหลดทั้งตาราง!)
    page_doc_ids = [d.doc_id for d in page_docs]
    items_by_doc = {}
    if page_doc_ids:
        page_items = session.exec(
            select(DocumentItem)
            .where(DocumentItem.doc_id.in_(page_doc_ids))
            .order_by(DocumentItem.item_id)
        ).all()
        for it in page_items:
            items_by_doc.setdefault(it.doc_id, []).append(it)

    return {
        "items": [
            serialize_document(
                doc=d,
                items=items_by_doc.get(d.doc_id, []),
                customer=customers_map.get(d.customer_id),
                creator_name=users_map.get(d.created_by, d.created_by),
                products_map=products_map,
            )
            for d in page_docs
        ],
        "total": total,
        "page": safe_page,
        "page_size": safe_ps,
        "total_pages": total_pages,
        "tabCounts": tab_counts,
        "availableMonths": avail_months,
        "availableDates": avail_dates,
    }


@app.post("/api/documents")
def create_document_api(
    payload: DocumentCreateRequest,
    session: SessionDep,
    actor: SalesOrAdminDep,
):
    code = payload.doc_type_code.strip().upper()
    if code not in ("QT", "INV"):
        raise HTTPException(
            status_code=400,
            detail="การสร้างเอกสารตั้งต้นใหม่รองรับเฉพาะ ใบเสนอราคา (QT) หรือ ใบแจ้งหนี้ (INV) เท่านั้น",
        )

    customer = session.get(Customer, payload.customer_id)
    if not customer:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลลูกค้าในระบบ")

    if not payload.items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการสินค้าอย่างน้อย 1 รายการ")

    flow_cond = (
        payload.flow_condition
        if payload.flow_condition in ("pay_first", "ship_first")
        else "pay_first"
    )
    doc_issue_date = parse_iso_date(payload.issue_date)

    # ตรวจสอบจำนวนและรวบรวมความต้องการสินค้าแยกตาม SKU
    requested_by_sku: dict[str, int] = {}
    resolved_lines: list[tuple[Product, int, float, float]] = []
    for line in payload.items:
        if line.quantity <= 0:
            raise HTTPException(status_code=400, detail="กรุณาระบุจำนวนสินค้าอย่างน้อย 1 หน่วย")
        prod = session.get(Product, line.sku_id)
        if not prod:
            raise HTTPException(status_code=404, detail=f"ไม่พบรหัสสินค้า {line.sku_id} ในคลัง")
        requested_by_sku[prod.sku_id] = requested_by_sku.get(prod.sku_id, 0) + line.quantity
        line_total = round(line.quantity * prod.unit_price, 2)
        resolved_lines.append((prod, line.quantity, prod.unit_price, line_total))

    # กรณีใบแจ้งหนี้ (INV) ต้องตรวจสต็อกและตัดสต็อกทันที
    if code == "INV":
        for sku_id, total_req in requested_by_sku.items():
            prod = session.get(Product, sku_id)
            if not prod or prod.stock_qty < total_req:
                raise HTTPException(
                    status_code=400,
                    detail=f'สินค้า "{prod.product_name if prod else sku_id}" มีไม่พอ (ต้องการ {total_req} คงเหลือ {prod.stock_qty if prod else 0})',
                )

    raw_sum = sum(lt for _, _, _, lt in resolved_lines)
    vat_snapshot = customer.vat_condition or "vat_out"
    subtotal, vat_amount, grand_total = calculate_vat_breakdown(raw_sum, vat_snapshot)

    new_doc_id = _generate_next_doc_id(session, code, doc_issue_date.year)
    now_utc = get_utc_now()

    if code == "QT":
        workflow_step = 1
        doc_status = "รอการตัดสินใจ"
        is_deducted = False
    else:
        workflow_step = 2
        doc_status = (
            "รอจัดส่ง (เครดิตส่งของก่อน)"
            if flow_cond == "ship_first"
            else "รอชำระเงิน (ก่อนส่งของ)"
        )
        is_deducted = True

    new_doc = Document(
        doc_id=new_doc_id,
        workflow_step=workflow_step,
        doc_type_code=code,
        ref_doc_id=None,
        customer_id=customer.customer_id,
        vat_condition=vat_snapshot,
        flow_condition=flow_cond,
        subtotal=subtotal,
        vat_amount=vat_amount,
        grand_total=grand_total,
        status=doc_status,
        is_stock_deducted=is_deducted,
        void_reason=None,
        created_by=actor.user_id,
        issue_date=doc_issue_date,
        created_at=now_utc,
    )
    session.add(new_doc)

    for prod, qty, unit_price, line_total in resolved_lines:
        session.add(
            DocumentItem(
                doc_id=new_doc_id,
                sku_id=prod.sku_id,
                quantity=qty,
                unit_price=unit_price,
                line_total=line_total,
            )
        )

    updated_products: list[Product] = []
    created_movements: list[tuple[StockMovement, str]] = []

    if code == "INV":
        touched_skus: dict[str, Product] = {}
        for prod, qty, _, _ in resolved_lines:
            prod.stock_qty -= qty
            prod.updated_at = now_utc
            session.add(prod)
            touched_skus[prod.sku_id] = prod

            mv = StockMovement(
                sku_id=prod.sku_id,
                movement_type="STOCK_OUT",
                change_qty=-qty,
                ref_doc_id=new_doc_id,
                checker_name=actor.full_name,
                performed_by=actor.user_id,
                note=f"ตัดสต็อกตามใบแจ้งหนี้ {new_doc_id}",
                created_at=now_utc,
            )
            session.add(mv)
            created_movements.append((mv, prod.product_name))
        updated_products = list(touched_skus.values())
        session.flush()
        for sku_key in touched_skus:
            sync_monthly_stock_balance(session, sku_key, now_utc)

    session.commit()
    session.refresh(new_doc)
    for p in updated_products:
        session.refresh(p)
    for mv, _ in created_movements:
        session.refresh(mv)

    return {
        "document": _build_serialized_document(session, new_doc),
        "updated_products": [serialize_product(p) for p in updated_products],
        "new_movements": [
            serialize_stock_movement(mv, pname) for mv, pname in created_movements
        ],
    }


@app.post("/api/documents/{source_doc_id}/advance")
def advance_document_step_api(
    source_doc_id: str,
    payload: DocumentAdvanceRequest,
    session: SessionDep,
    actor: CurrentUserDep,
):
    source_doc = session.get(Document, source_doc_id)
    if not source_doc or source_doc.status == SUPERSEDED_DOC_STATUS:
        raise HTTPException(status_code=404, detail="ไม่พบเอกสารต้นทางหรือเอกสารถูกส่งต่อไปแล้ว")
    if source_doc.status in ("ยกเลิก", "เสร็จสิ้น"):
        raise HTTPException(
            status_code=400,
            detail=f"ไม่สามารถส่งต่อเอกสารที่มีสถานะ '{source_doc.status}' ได้",
        )

    target_code = payload.target_type_code.strip().upper()
    if target_code not in ("INV", "RE", "DO"):
        raise HTTPException(status_code=400, detail="ประเภทเอกสารปลายทางไม่ถูกต้อง")

    # ตรวจสอบสิทธิ์ตามตำแหน่ง (Sales/Admin vs Warehouse/Admin)
    if target_code in ("INV", "RE") and actor.role not in ("Admin", "Sales"):
        raise HTTPException(
            status_code=403,
            detail="เฉพาะฝ่ายขาย (Sales) หรือผู้ดูแลระบบ (Admin) เท่านั้นที่ออกใบแจ้งหนี้และใบเสร็จรับเงินได้",
        )
    if target_code == "DO" and actor.role not in ("Admin", "Warehouse"):
        raise HTTPException(
            status_code=403,
            detail="เฉพาะฝ่ายคลังสินค้า (Warehouse) หรือผู้ดูแลระบบ (Admin) เท่านั้นที่อนุมัติใบส่งของได้",
        )

    source_items = session.exec(
        select(DocumentItem)
        .where(DocumentItem.doc_id == source_doc.doc_id)
        .order_by(DocumentItem.item_id)
    ).all()
    if not source_items:
        raise HTTPException(status_code=400, detail="เอกสารต้นทางไม่มีรายการสินค้า")

    flow_cond = (
        payload.flow_condition
        if payload.flow_condition in ("pay_first", "ship_first")
        else (source_doc.flow_condition or "pay_first")
    )
    next_issue_date = parse_iso_date(payload.issue_date)
    now_utc = get_utc_now()

    updated_products: list[Product] = []
    created_movements: list[tuple[StockMovement, str]] = []

    # 1. QT -> INV (จุดตัดสต็อกทันที!)
    if target_code == "INV":
        if source_doc.doc_type_code != "QT" or source_doc.status != "รอการตัดสินใจ":
            raise HTTPException(
                status_code=400,
                detail="ต้องอ้างอิงจากใบเสนอราคา (QT) ที่อยู่ในสถานะรอการตัดสินใจเท่านั้น",
            )

        requested_by_sku: dict[str, int] = {}
        for it in source_items:
            requested_by_sku[it.sku_id] = requested_by_sku.get(it.sku_id, 0) + it.quantity

        for sku_id, total_req in requested_by_sku.items():
            prod = session.get(Product, sku_id)
            if not prod or prod.stock_qty < total_req:
                raise HTTPException(
                    status_code=400,
                    detail=f'สต็อกสินค้าไม่เพียงพอ: "{prod.product_name if prod else sku_id}" ต้องการ {total_req} {prod.unit if prod else ""} แต่คงเหลือ {prod.stock_qty if prod else 0} {prod.unit if prod else ""}',
                )

        new_step = 2
        new_status = (
            "รอจัดส่ง (เครดิตส่งของก่อน)"
            if flow_cond == "ship_first"
            else "รอชำระเงิน (ก่อนส่งของ)"
        )
        new_is_deducted = True
        deduct_now = True

    # 2. INV หรือ DO -> RE (ใบเสร็จรับเงิน)
    elif target_code == "RE":
        valid_inv_for_re = source_doc.doc_type_code == "INV" and source_doc.status in (
            "รอชำระเงิน (ก่อนส่งของ)",
            "รอจัดส่ง",
        )
        valid_do_for_re = (
            source_doc.doc_type_code == "DO"
            and source_doc.status == "จัดส่งแล้ว / รอชำระเงิน"
        )
        if not (valid_inv_for_re or valid_do_for_re):
            raise HTTPException(
                status_code=400,
                detail="เอกสารต้นทางไม่อยู่ในสถานะที่สามารถออกใบเสร็จรับเงินได้",
            )
        is_finishing = source_doc.doc_type_code == "DO"
        new_step = 4 if is_finishing else 3
        new_status = "เสร็จสิ้น" if is_finishing else "ชำระเงินแล้ว / รอคลังจัดส่ง"
        new_is_deducted = not is_finishing
        deduct_now = False

    # 3. RE หรือ INV -> DO (ใบส่งของ โดยฝ่ายคลังสินค้า)
    else:
        valid_re_for_do = (
            source_doc.doc_type_code == "RE"
            and source_doc.status == "ชำระเงินแล้ว / รอคลังจัดส่ง"
        )
        valid_inv_for_do = source_doc.doc_type_code == "INV" and source_doc.status in (
            "รอจัดส่ง (เครดิตส่งของก่อน)",
            "รอจัดส่ง",
        )
        if not (valid_re_for_do or valid_inv_for_do):
            raise HTTPException(
                status_code=400,
                detail="เอกสารต้นทางไม่อยู่ในสถานะที่สามารถอนุมัติใบส่งของได้",
            )
        is_finishing = source_doc.doc_type_code == "RE"
        new_step = 4 if is_finishing else 3
        new_status = "เสร็จสิ้น" if is_finishing else "จัดส่งแล้ว / รอชำระเงิน"
        new_is_deducted = not is_finishing
        deduct_now = False

    new_doc_id = _generate_next_doc_id(session, target_code, next_issue_date.year)

    # เก็บเอกสารต้นทางไว้ในตารางเพื่อรักษา Foreign Key Integrity (ref_doc_id) โดยปรับสถานะเป็นส่งต่อสเต็ปถัดไปแล้ว
    source_doc.status = SUPERSEDED_DOC_STATUS
    source_doc.is_stock_deducted = False
    session.add(source_doc)

    new_doc = Document(
        doc_id=new_doc_id,
        workflow_step=new_step,
        doc_type_code=target_code,
        ref_doc_id=source_doc.doc_id,
        customer_id=source_doc.customer_id,
        vat_condition=source_doc.vat_condition,
        flow_condition=flow_cond,
        subtotal=source_doc.subtotal,
        vat_amount=source_doc.vat_amount,
        grand_total=source_doc.grand_total,
        status=new_status,
        is_stock_deducted=new_is_deducted,
        void_reason=None,
        created_by=actor.user_id,
        issue_date=next_issue_date,
        created_at=now_utc,
    )
    session.add(new_doc)

    for it in source_items:
        session.add(
            DocumentItem(
                doc_id=new_doc_id,
                sku_id=it.sku_id,
                quantity=it.quantity,
                unit_price=it.unit_price,
                line_total=it.line_total,
            )
        )

    if deduct_now:
        touched_skus: dict[str, Product] = {}
        for it in source_items:
            prod = session.get(Product, it.sku_id)
            if prod:
                prod.stock_qty -= it.quantity
                prod.updated_at = now_utc
                session.add(prod)
                touched_skus[prod.sku_id] = prod

                mv = StockMovement(
                    sku_id=prod.sku_id,
                    movement_type="STOCK_OUT",
                    change_qty=-it.quantity,
                    ref_doc_id=new_doc_id,
                    checker_name=actor.full_name,
                    performed_by=actor.user_id,
                    note=f"ตัดสต็อกตามใบแจ้งหนี้ {new_doc_id}",
                    created_at=now_utc,
                )
                session.add(mv)
                created_movements.append((mv, prod.product_name))
        updated_products = list(touched_skus.values())
        session.flush()
        for sku_key in touched_skus:
            sync_monthly_stock_balance(session, sku_key, now_utc)

    session.commit()
    session.refresh(new_doc)
    for p in updated_products:
        session.refresh(p)
    for mv, _ in created_movements:
        session.refresh(mv)

    return {
        "removed_doc_id": source_doc.doc_id,
        "document": _build_serialized_document(session, new_doc),
        "updated_products": [serialize_product(p) for p in updated_products],
        "new_movements": [
            serialize_stock_movement(mv, pname) for mv, pname in created_movements
        ],
    }


@app.post("/api/documents/{doc_id}/void")
def void_document_api(
    doc_id: str,
    payload: DocumentVoidRequest,
    session: SessionDep,
    actor: SalesOrAdminDep,
):
    target_doc = session.get(Document, doc_id)
    if not target_doc or target_doc.status == SUPERSEDED_DOC_STATUS:
        raise HTTPException(status_code=404, detail="ไม่พบเอกสารในระบบ")

    if target_doc.status == "ยกเลิก":
        raise HTTPException(status_code=400, detail="เอกสารฉบับนี้ถูกยกเลิกไปแล้ว")
    if target_doc.status == "เสร็จสิ้น":
        raise HTTPException(
            status_code=400,
            detail="ไม่สามารถยกเลิกเอกสารที่ปิดการขายเสร็จสิ้นแล้วได้",
        )

    reason_clean = payload.reason.strip()
    if not reason_clean:
        raise HTTPException(
            status_code=400,
            detail="กรุณากรอกสาเหตุการยกเลิกเอกสารก่อนยืนยัน",
        )

    should_return_stock = (
        target_doc.is_stock_deducted
        or target_doc.doc_type_code in ("INV", "DO")
        or (target_doc.doc_type_code == "RE" and target_doc.status != "เสร็จสิ้น")
    )

    doc_items = session.exec(
        select(DocumentItem)
        .where(DocumentItem.doc_id == target_doc.doc_id)
        .order_by(DocumentItem.item_id)
    ).all()

    now_utc = get_utc_now()
    updated_products: list[Product] = []
    created_movements: list[tuple[StockMovement, str]] = []

    if should_return_stock and doc_items:
        touched_skus: dict[str, Product] = {}
        for it in doc_items:
            prod = session.get(Product, it.sku_id)
            if prod:
                prod.stock_qty += it.quantity
                prod.updated_at = now_utc
                session.add(prod)
                touched_skus[prod.sku_id] = prod

                mv = StockMovement(
                    sku_id=prod.sku_id,
                    movement_type="VOID_RETURN",
                    change_qty=it.quantity,
                    ref_doc_id=target_doc.doc_id,
                    checker_name=actor.full_name,
                    performed_by=actor.user_id,
                    note=reason_clean,
                    created_at=now_utc,
                )
                session.add(mv)
                created_movements.append((mv, prod.product_name))
        updated_products = list(touched_skus.values())
        session.flush()
        for sku_key in touched_skus:
            sync_monthly_stock_balance(session, sku_key, now_utc)

    target_doc.status = "ยกเลิก"
    target_doc.is_stock_deducted = False
    target_doc.void_reason = reason_clean
    session.add(target_doc)

    session.commit()
    session.refresh(target_doc)
    for p in updated_products:
        session.refresh(p)
    for mv, _ in created_movements:
        session.refresh(mv)

    return {
        "document": _build_serialized_document(session, target_doc),
        "stock_returned": bool(created_movements),
        "updated_products": [serialize_product(p) for p in updated_products],
        "new_movements": [
            serialize_stock_movement(mv, pname) for mv, pname in created_movements
        ],
    }


# ==============================================================================
# 6. ระบบแดชบอร์ดผู้บริหารและเป้าหมายยอดขาย (Executive Dashboard API - UC08)
# คำนวณสดจากตาราง documents, products และ stock_movements ใน database.py
# ==============================================================================
@app.get("/api/dashboard")
def get_dashboard_summary_api(session: SessionDep, _current_user: CurrentUserDep):
    return build_dashboard_payload(session)


@app.get("/api/dashboard/targets")
def get_monthly_targets_api(_current_user: CurrentUserDep):
    return load_monthly_targets()


@app.put("/api/dashboard/targets")
def update_monthly_targets_api(
    payload: MonthlyTargetUpdateRequest,
    actor: ExecutiveOrAdminDep,
):
    yr = payload.year.strip()
    if yr not in ("2024", "2025", "2026"):
        raise HTTPException(status_code=400, detail="ปีของเป้าหมายยอดขายไม่ถูกต้อง")
    if not payload.targets:
        raise HTTPException(status_code=400, detail="กรุณาระบุข้อมูลเป้าหมายรายเดือน")
    for m_key, m_val in payload.targets.items():
        if float(m_val) < 0:
            raise HTTPException(
                status_code=400,
                detail=f"เป้าหมายของเดือน {m_key} ต้องไม่ติดลบ",
            )

    return save_monthly_targets(
        year=yr,
        targets_map=payload.targets,
        note=payload.note,
        actor=actor,
    )


# ==============================================================================
# 7. ระบบออกรายงานธุรกิจทั้ง 6 หมวด และส่งออกไฟล์ Excel CSV (Business Reports API - UC09)
# ดึงข้อมูลจากตารางทั้ง 6 ใน database.py พร้อมสร้างไฟล์ UTF-8 BOM CSV
# ==============================================================================
VALID_REPORT_TYPES = {
    "yoy_compare",
    "sales_vat",
    "stock_movement",
    "inventory_reorder",
    "customer_billing",
    "void_audit",
}


@app.get("/api/reports")
def get_reports_dataset_api(session: SessionDep, _actor: ExecutiveOrAdminDep):
    return build_reports_payload(session)


@app.get("/api/reports/stock-ledger")
def get_stock_ledger_report_api(
    session: SessionDep,
    _actor: ExecutiveOrAdminDep,
    year: str = "2026",
    month: str = "พ.ย.",
    view_mode: str = "summary",
    sku_id: str = "",
    page: int = 1,
    page_size: int = 15,
):
    return build_stock_ledger_response(
        session=session,
        stock_year=year,
        stock_month=month,
        view_mode=view_mode,
        sku_id=sku_id,
        page=page,
        page_size=page_size,
    )


@app.get("/api/reports/export")
def export_report_csv_api(
    session: SessionDep,
    _actor: ExecutiveOrAdminDep,
    report_type: str = "yoy_compare",
    year_filter: str = "ALL",
    month_filter: str = "ALL",
    date_filter: str = "ALL",
    main_year: str = "2026",
    compare_year: str = "2025",
    compare_basis: str = "prev_year",
    base_month: str = "",
    custom_month: str = "",
    vat_filter: str = "ALL",
    log_filter: str = "ALL",
    stock_filter: str = "ALL",
    stock_view_mode: str = "summary",
    stock_year: str = "2026",
    stock_month: str = "พ.ย.",
    sku_id: str = "",
):
    if report_type not in VALID_REPORT_TYPES:
        raise HTTPException(status_code=400, detail="ประเภทรายงานไม่ถูกต้อง")

    filename, csv_content = generate_report_csv(
        session=session,
        report_type=report_type,
        year_filter=year_filter,
        month_filter=month_filter,
        date_filter=date_filter,
        main_year=main_year,
        compare_year=compare_year,
        compare_basis=compare_basis,
        base_month=base_month,
        custom_month=custom_month,
        vat_filter=vat_filter,
        log_filter=log_filter,
        stock_filter=stock_filter,
        stock_view_mode=stock_view_mode,
        stock_year=stock_year,
        stock_month=stock_month,
        sku_id=sku_id,
    )
    encoded_filename = quote(filename)
    return Response(
        content=csv_content.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f"attachment; filename=\"report.csv\"; filename*=UTF-8''{encoded_filename}"
        },
    )
