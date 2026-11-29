from datetime import date, datetime
from sqlmodel import Field, Session, SQLModel, create_engine

# ==============================================================================
# ส่วนที่ 1: โมเดลตารางฐานข้อมูลทั้ง 6 ตาราง (SQLModel Models)
# ออกแบบตรงตาม ER Diagram ของระบบ Mangkang Flow 100%
# ==============================================================================


# 1. ตารางผู้ใช้งานระบบ (users) - เก็บบัญชีและสิทธิ์ RBAC 4 ตำแหน่ง
class User(SQLModel, table=True):
    __tablename__ = "users"

    user_id: str = Field(max_length=20, primary_key=True)  # เช่น "U-001"
    full_name: str = Field(max_length=100)
    email: str = Field(max_length=100, unique=True, index=True)
    password_hash: str = Field(max_length=255)
    role: str = Field(max_length=20, index=True)  # Admin | Executive | Sales | Warehouse
    status: str = Field(default="ACTIVE", max_length=20)  # ACTIVE | SUSPENDED
    created_at: datetime = Field(default_factory=datetime.now)


# 2. ตารางข้อมูลลูกค้า (customers) - เก็บโปรไฟล์และเงื่อนไขภาษี 3 รูปแบบ
class Customer(SQLModel, table=True):
    __tablename__ = "customers"

    customer_id: str = Field(max_length=20, primary_key=True)  # เช่น "CUST-001"
    company_name: str = Field(max_length=150, index=True)
    customer_type: str = Field(default="นิติบุคคล", max_length=50)
    tax_id: str = Field(max_length=13, index=True)
    vat_condition: str = Field(default="vat_out", max_length=20)  # vat_out | vat_in | no_vat
    contact_person: str | None = Field(default=None, max_length=100)
    phone: str = Field(max_length=30)
    address: str | None = Field(default=None)
    credit_term_days: int = Field(default=30)
    created_at: datetime = Field(default_factory=datetime.now)


# 3. ตารางคลังสินค้าเครื่องเขียน (products)
class Product(SQLModel, table=True):
    __tablename__ = "products"

    sku_id: str = Field(max_length=20, primary_key=True)  # เช่น "SKU-A01"
    product_name: str = Field(max_length=150, index=True)
    category: str = Field(max_length=80, index=True)
    unit: str = Field(max_length=30)  # กล่อง | แพ็ค | โหล
    unit_price: float = Field(default=0.0, ge=0)  # ราคาขายต่อหน่วย
    stock_qty: int = Field(default=0, ge=0)  # จำนวนคงเหลือปัจจุบัน
    min_reorder_qty: int = Field(default=10, ge=0)  # จุดสั่งซื้อขั้นต่ำ (Min Reorder Point)
    damaged_qty: int = Field(default=0, ge=0)  # จำนวนของเสียเคลมสะสม
    updated_at: datetime = Field(default_factory=datetime.now)


# 4. ตารางหัวเอกสารธุรกิจ 4 ขั้นตอน (documents)
class Document(SQLModel, table=True):
    __tablename__ = "documents"

    doc_id: str = Field(max_length=25, primary_key=True)  # เช่น "INV-2026-008"
    workflow_step: int = Field(ge=1, le=4)  # ขั้นตอนที่ 1 ถึง 4
    doc_type_code: str = Field(max_length=10, index=True)  # QT | INV | RE | DO

    # Self-Referencing Foreign Key: ชี้กลับไปหาเอกสารสเต็ปก่อนหน้าในตารางเดียวกัน (เป็น None ได้ถ้าเป็นเอกสารเริ่มต้น)
    ref_doc_id: str | None = Field(
        default=None, max_length=25, foreign_key="documents.doc_id"
    )

    # Foreign Key เชื่อมไปยังตาราง customers
    customer_id: str = Field(
        max_length=20, foreign_key="customers.customer_id", index=True
    )

    # Snapshot เงื่อนไขภาษี ณ วันที่ออกบิล (ป้องกันบิลเก่าเพี้ยนเวลาแก้ข้อมูลลูกค้าในอนาคต)
    vat_condition: str = Field(default="vat_out", max_length=20)

    # เงื่อนไขการค้า: pay_first (รับเงินก่อนส่งของ) | ship_first (ส่งของก่อนรับเงิน/เครดิต)
    flow_condition: str = Field(default="pay_first", max_length=20)

    subtotal: float = Field(default=0.0)
    vat_amount: float = Field(default=0.0)
    grand_total: float = Field(default=0.0)
    status: str = Field(max_length=60, index=True)
    is_stock_deducted: bool = Field(default=False)
    void_reason: str | None = Field(default=None)

    # Foreign Key เชื่อมไปยังผู้ใช้งานที่สร้างเอกสารในตาราง users
    created_by: str = Field(max_length=20, foreign_key="users.user_id")
    issue_date: date = Field(default_factory=date.today)
    created_at: datetime = Field(default_factory=datetime.now)


# 5. ตารางรายการสินค้าย่อยในเอกสาร (document_items)
class DocumentItem(SQLModel, table=True):
    __tablename__ = "document_items"

    # ใช้ int | None = Field(default=None, primary_key=True) เพื่อให้ฐานข้อมูลรันตัวเลขอัตโนมัติ (Auto-Increment / SERIAL)
    item_id: int | None = Field(default=None, primary_key=True)
    doc_id: str = Field(max_length=25, foreign_key="documents.doc_id", index=True)
    sku_id: str = Field(max_length=20, foreign_key="products.sku_id", index=True)
    quantity: int = Field(gt=0)
    unit_price: float = Field(ge=0)
    line_total: float = Field(ge=0)


# 6. ตารางประวัติเช็คสต็อกและความเคลื่อนไหว (stock_movements)
class StockMovement(SQLModel, table=True):
    __tablename__ = "stock_movements"

    log_id: int | None = Field(default=None, primary_key=True)
    sku_id: str = Field(max_length=20, foreign_key="products.sku_id", index=True)

    # ประเภทรายการ: STOCK_IN | STOCK_OUT | VOID_RETURN | ADJUST_ADD | ADJUST_SUBTRACT | CLAIM_RESTOCK | CLAIM_DAMAGED
    movement_type: str = Field(max_length=30, index=True)
    change_qty: int  # ค่าบวก (+) คือสต็อกเพิ่ม, ค่าลบ (-) คือสต็อกลด

    # อ้างอิงเลขเอกสาร (เป็น None ได้กรณีรับของเข้าหรือเช็คสต็อกทั่วไปที่ไม่ได้ผูกบิลขาย)
    ref_doc_id: str | None = Field(
        default=None, max_length=25, foreign_key="documents.doc_id"
    )

    checker_name: str = Field(max_length=100)  # ชื่อผู้ตรวจเช็คสต็อก
    performed_by: str = Field(max_length=20, foreign_key="users.user_id")
    note: str  # เหตุผล / รายละเอียดการตรวจสอบ (บังคับระบุ)
    created_at: datetime = Field(default_factory=datetime.now)


# ==============================================================================
# ส่วนที่ 2: การสร้างตัวเชื่อมต่อฐานข้อมูล (Database Engine & Tables)
# รูปแบบเดียวกับ SQLModel Official Tutorial
# ==============================================================================

sqlite_file_name = "database.db"
sqlite_url = f"sqlite:///{sqlite_file_name}"

# หมายเหตุ: ในอนาคตเมื่อต้องการเปลี่ยนไปใช้ PostgreSQL จริง
# เพียงแค่เปลี่ยน URL ด้านบนเป็นรูปแบบ:
# postgres_url = "postgresql://username:password@localhost:5432/mangkang_db"
# แล้วส่ง postgres_url เข้าไปใน create_engine(postgres_url, echo=True) ได้ทันทีโดยไม่ต้องแก้คลาสตารางเลย!

connect_args = {"check_same_thread": False}
engine = create_engine(sqlite_url, echo=True, connect_args=connect_args)


def create_db_and_tables():
    """คำสั่งสร้างไฟล์ database.db และตารางทั้งหมดที่สืบทอดจาก SQLModel (table=True)"""
    SQLModel.metadata.create_all(engine)


def get_session():
    """ฟังก์ชันเปิด-ปิด Session อัตโนมัติสำหรับให้ FastAPI เรียกใช้ในแต่ละ Request"""
    with Session(engine) as session:
        yield session


# หากรันไฟล์นี้โดยตรง (python database.py) จะทำการสร้างไฟล์ database.db และตารางทั้ง 6 ทันที
if __name__ == "__main__":
    create_db_and_tables()
    print("สร้างไฟล์ database.db และตารางทั้ง 6 ตารางเรียบร้อยแล้ว!")
