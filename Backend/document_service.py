from datetime import date, datetime, timedelta, timezone
from sqlmodel import Session, select

from database import Customer, Document, DocumentItem, Product, User, engine
from warehouse_service import BKK_TZ, THAI_SHORT_MONTHS

SUPERSEDED_DOC_STATUS = "ส่งต่อสเต็ปถัดไปแล้ว"

DOC_TYPE_TITLES = {
    "QT": "ใบเสนอราคา",
    "INV": "ใบแจ้งหนี้",
    "RE": "ใบเสร็จรับเงิน",
    "DO": "ใบส่งของ",
}


def format_date_to_thai_short(d: date | None) -> str:
    """แปลง date (YYYY-MM-DD) เป็นข้อความภาษาไทย เช่น '15 พ.ย. 2026'"""
    target = d or date.today()
    month_name = THAI_SHORT_MONTHS[target.month - 1]
    return f"{target.day} {month_name} {target.year}"


def parse_iso_date(iso_str: str | None) -> date:
    """แปลงสตริง YYYY-MM-DD จาก <input type='date'> เป็นอ็อบเจกต์ date"""
    if not iso_str:
        return datetime.now(BKK_TZ).date()
    try:
        return date.fromisoformat(iso_str.strip())
    except ValueError:
        return datetime.now(BKK_TZ).date()


def calculate_vat_breakdown(raw_total: float, vat_condition: str) -> tuple[float, float, float]:
    """คำนวณ (subtotal, vat_amount, grand_total) ปัดเศษทศนิยม 2 ตำแหน่งตามรูปแบบภาษี 3 แบบ"""
    total = round(float(raw_total or 0.0), 2)
    if vat_condition == "vat_in":
        subtotal = round(total / 1.07, 2)
        vat_amount = round(total - subtotal, 2)
        return subtotal, vat_amount, total
    if vat_condition == "no_vat":
        return total, 0.0, total
    # default: vat_out (ราคาสินค้า + VAT 7%)
    subtotal = total
    vat_amount = round(subtotal * 0.07, 2)
    grand_total = round(subtotal + vat_amount, 2)
    return subtotal, vat_amount, grand_total


def serialize_document(
    doc: Document,
    items: list[DocumentItem],
    customer: Customer | None,
    creator_name: str,
    products_map: dict[str, Product],
) -> dict:
    """แปลงข้อมูล Document + DocumentItem จากฐานข้อมูลให้อยู่ในรูปแบบที่ SalesView/Dashboard/Reports ใช้งานได้ทันที"""
    serialized_items = []
    for it in items:
        prod = products_map.get(it.sku_id)
        serialized_items.append(
            {
                "item_id": it.item_id,
                "sku": it.sku_id,
                "sku_id": it.sku_id,
                "name": prod.product_name if prod else it.sku_id,
                "unit": prod.unit if prod else "หน่วย",
                "qty": it.quantity,
                "quantity": it.quantity,
                "price": it.unit_price,
                "unit_price": it.unit_price,
                "lineTotal": it.line_total,
                "line_total": it.line_total,
            }
        )

    return {
        "id": doc.doc_id,
        "doc_id": doc.doc_id,
        "step": doc.workflow_step,
        "workflow_step": doc.workflow_step,
        "docTypeCode": doc.doc_type_code,
        "doc_type_code": doc.doc_type_code,
        "type": DOC_TYPE_TITLES.get(doc.doc_type_code, doc.doc_type_code),
        "refDocId": doc.ref_doc_id,
        "ref_doc_id": doc.ref_doc_id,
        "customerId": doc.customer_id,
        "customer_id": doc.customer_id,
        "customer": customer.company_name if customer else doc.customer_id,
        "taxId": customer.tax_id if customer else "",
        "vatCondition": doc.vat_condition,
        "vat_condition": doc.vat_condition,
        "flowCondition": doc.flow_condition,
        "flow_condition": doc.flow_condition,
        "subtotal": doc.subtotal,
        "vatAmount": doc.vat_amount,
        "vat_amount": doc.vat_amount,
        "amount": doc.grand_total,
        "grand_total": doc.grand_total,
        "status": doc.status,
        "stockDeducted": doc.is_stock_deducted,
        "is_stock_deducted": doc.is_stock_deducted,
        "voidReason": doc.void_reason,
        "void_reason": doc.void_reason,
        "createdBy": creator_name,
        "created_by": doc.created_by,
        "date": format_date_to_thai_short(doc.issue_date),
        "issueDateISO": doc.issue_date.isoformat() if doc.issue_date else "",
        "issue_date": doc.issue_date.isoformat() if doc.issue_date else "",
        "items": serialized_items,
    }


def _bkk_created_utc(year: int, month: int, day: int, hour: int = 10, minute: int = 0) -> datetime:
    return datetime(year, month, day, hour, minute, tzinfo=BKK_TZ).astimezone(timezone.utc)


def seed_initial_documents():
    """เพิ่มข้อมูลเอกสารธุรกิจตั้งต้น 21 รายการ พร้อมรายการสินค้าย่อย (document_items) ลงฐานข้อมูลอัตโนมัติ"""
    with Session(engine) as session:
        existing_doc = session.exec(select(Document)).first()
        if existing_doc:
            return

        seed_specs = [
            {
                "doc_id": "QT-2026-089",
                "workflow_step": 1,
                "doc_type_code": "QT",
                "ref_doc_id": None,
                "customer_id": "CUST-002",
                "vat_condition": "vat_in",
                "flow_condition": "pay_first",
                "subtotal": 12112.15,
                "vat_amount": 847.85,
                "grand_total": 12960.0,
                "status": "รอการตัดสินใจ",
                "is_stock_deducted": False,
                "void_reason": None,
                "created_by": "U-003",
                "issue_date": date(2026, 11, 15),
                "created_at": _bkk_created_utc(2026, 11, 15, 10, 30),
                "items": [
                    ("SKU-C09", 10, 960.0),
                    ("SKU-A02", 6, 240.0),
                    ("SKU-C05", 6, 320.0),
                ],
            },
            {
                "doc_id": "QT-2026-088",
                "workflow_step": 1,
                "doc_type_code": "QT",
                "ref_doc_id": None,
                "customer_id": "CUST-005",
                "vat_condition": "vat_in",
                "flow_condition": "pay_first",
                "subtotal": 27102.80,
                "vat_amount": 1897.20,
                "grand_total": 29000.0,
                "status": "รอการตัดสินใจ",
                "is_stock_deducted": False,
                "void_reason": None,
                "created_by": "U-003",
                "issue_date": date(2026, 11, 15),
                "created_at": _bkk_created_utc(2026, 11, 15, 9, 15),
                "items": [
                    ("SKU-A01", 50, 580.0),
                ],
            },
            {
                "doc_id": "INV-2026-008",
                "workflow_step": 2,
                "doc_type_code": "INV",
                "ref_doc_id": "QT-2026-085",
                "customer_id": "CUST-001",
                "vat_condition": "vat_out",
                "flow_condition": "pay_first",
                "subtotal": 19000.0,
                "vat_amount": 1330.0,
                "grand_total": 20330.0,
                "status": "รอชำระเงิน (ก่อนส่งของ)",
                "is_stock_deducted": True,
                "void_reason": None,
                "created_by": "U-003",
                "issue_date": date(2026, 11, 14),
                "created_at": _bkk_created_utc(2026, 11, 14, 14, 20),
                "items": [
                    ("SKU-A01", 20, 580.0),
                    ("SKU-B12", 5, 720.0),
                    ("SKU-C05", 10, 320.0),
                    ("SKU-B15", 4, 150.0),
                ],
            },
            {
                "doc_id": "INV-2026-007",
                "workflow_step": 2,
                "doc_type_code": "INV",
                "ref_doc_id": "QT-2026-084",
                "customer_id": "CUST-007",
                "vat_condition": "vat_out",
                "flow_condition": "ship_first",
                "subtotal": 11500.0,
                "vat_amount": 805.0,
                "grand_total": 12305.0,
                "status": "รอจัดส่ง (เครดิตส่งของก่อน)",
                "is_stock_deducted": True,
                "void_reason": None,
                "created_by": "U-003",
                "issue_date": date(2026, 11, 14),
                "created_at": _bkk_created_utc(2026, 11, 14, 16, 10),
                "items": [
                    ("SKU-A05", 10, 1150.0),
                ],
            },
            {
                "doc_id": "RE-2026-020",
                "workflow_step": 3,
                "doc_type_code": "RE",
                "ref_doc_id": "INV-2026-006",
                "customer_id": "CUST-010",
                "vat_condition": "vat_out",
                "flow_condition": "pay_first",
                "subtotal": 15600.0,
                "vat_amount": 1092.0,
                "grand_total": 16692.0,
                "status": "ชำระเงินแล้ว / รอคลังจัดส่ง",
                "is_stock_deducted": True,
                "void_reason": None,
                "created_by": "U-003",
                "issue_date": date(2026, 11, 13),
                "created_at": _bkk_created_utc(2026, 11, 13, 15, 40),
                "items": [
                    ("SKU-B12", 10, 720.0),
                    ("SKU-A04", 20, 420.0),
                ],
            },
            {
                "doc_id": "DO-2026-042",
                "workflow_step": 3,
                "doc_type_code": "DO",
                "ref_doc_id": "INV-2026-005",
                "customer_id": "CUST-003",
                "vat_condition": "vat_out",
                "flow_condition": "ship_first",
                "subtotal": 14500.0,
                "vat_amount": 1015.0,
                "grand_total": 15515.0,
                "status": "จัดส่งแล้ว / รอชำระเงิน",
                "is_stock_deducted": True,
                "void_reason": None,
                "created_by": "U-004",
                "issue_date": date(2026, 11, 12),
                "created_at": _bkk_created_utc(2026, 11, 12, 15, 0),
                "items": [
                    ("SKU-A01", 25, 580.0),
                ],
            },
            {
                "doc_id": "DO-2026-041",
                "workflow_step": 3,
                "doc_type_code": "DO",
                "ref_doc_id": "INV-2026-004",
                "customer_id": "CUST-013",
                "vat_condition": "vat_in",
                "flow_condition": "ship_first",
                "subtotal": 18317.76,
                "vat_amount": 1282.24,
                "grand_total": 19600.0,
                "status": "จัดส่งแล้ว / รอชำระเงิน",
                "is_stock_deducted": True,
                "void_reason": None,
                "created_by": "U-004",
                "issue_date": date(2026, 11, 12),
                "created_at": _bkk_created_utc(2026, 11, 12, 13, 30),
                "items": [
                    ("SKU-A03", 20, 980.0),
                ],
            },
            {
                "doc_id": "DO-2026-040",
                "workflow_step": 3,
                "doc_type_code": "DO",
                "ref_doc_id": "INV-2026-003",
                "customer_id": "CUST-006",
                "vat_condition": "vat_out",
                "flow_condition": "ship_first",
                "subtotal": 8500.0,
                "vat_amount": 595.0,
                "grand_total": 9095.0,
                "status": "จัดส่งแล้ว / รอชำระเงิน",
                "is_stock_deducted": True,
                "void_reason": None,
                "created_by": "U-004",
                "issue_date": date(2026, 11, 11),
                "created_at": _bkk_created_utc(2026, 11, 11, 14, 0),
                "items": [
                    ("SKU-D10", 10, 850.0),
                ],
            },
            {
                "doc_id": "RE-2026-019",
                "workflow_step": 4,
                "doc_type_code": "RE",
                "ref_doc_id": "DO-2026-039",
                "customer_id": "CUST-004",
                "vat_condition": "no_vat",
                "flow_condition": "ship_first",
                "subtotal": 5990.0,
                "vat_amount": 0.0,
                "grand_total": 5990.0,
                "status": "เสร็จสิ้น",
                "is_stock_deducted": False,
                "void_reason": None,
                "created_by": "U-003",
                "issue_date": date(2026, 11, 11),
                "created_at": _bkk_created_utc(2026, 11, 11, 11, 30),
                "items": [
                    ("SKU-A01", 5, 580.0),
                    ("SKU-D08", 6, 290.0),
                    ("SKU-D03", 10, 135.0),
                ],
            },
            {
                "doc_id": "RE-2026-018",
                "workflow_step": 4,
                "doc_type_code": "RE",
                "ref_doc_id": "DO-2026-038",
                "customer_id": "CUST-008",
                "vat_condition": "vat_in",
                "flow_condition": "ship_first",
                "subtotal": 9158.88,
                "vat_amount": 641.12,
                "grand_total": 9800.0,
                "status": "เสร็จสิ้น",
                "is_stock_deducted": False,
                "void_reason": None,
                "created_by": "U-003",
                "issue_date": date(2026, 11, 10),
                "created_at": _bkk_created_utc(2026, 11, 10, 16, 0),
                "items": [
                    ("SKU-B20", 20, 490.0),
                ],
            },
            {
                "doc_id": "RE-2026-017",
                "workflow_step": 4,
                "doc_type_code": "RE",
                "ref_doc_id": "DO-2026-037",
                "customer_id": "CUST-009",
                "vat_condition": "no_vat",
                "flow_condition": "ship_first",
                "subtotal": 16200.0,
                "vat_amount": 0.0,
                "grand_total": 16200.0,
                "status": "เสร็จสิ้น",
                "is_stock_deducted": False,
                "void_reason": None,
                "created_by": "U-003",
                "issue_date": date(2026, 11, 10),
                "created_at": _bkk_created_utc(2026, 11, 10, 15, 0),
                "items": [
                    ("SKU-C11", 30, 540.0),
                ],
            },
            {
                "doc_id": "INV-2026-002",
                "workflow_step": 2,
                "doc_type_code": "INV",
                "ref_doc_id": "QT-2026-079",
                "customer_id": "CUST-003",
                "vat_condition": "vat_out",
                "flow_condition": "pay_first",
                "subtotal": 8640.0,
                "vat_amount": 604.8,
                "grand_total": 9244.8,
                "status": "ยกเลิก",
                "is_stock_deducted": False,
                "void_reason": "ลูกค้าขอเปลี่ยนขนาดแฟ้ม ดึงสต็อกคืนคลัง",
                "created_by": "U-003",
                "issue_date": date(2026, 11, 10),
                "created_at": _bkk_created_utc(2026, 11, 10, 11, 15),
                "items": [
                    ("SKU-B12", 12, 720.0),
                ],
            },
            {
                "doc_id": "DO-2026-036A",
                "workflow_step": 3,
                "doc_type_code": "DO",
                "ref_doc_id": "INV-2026-002A",
                "customer_id": "CUST-009",
                "vat_condition": "no_vat",
                "flow_condition": "ship_first",
                "subtotal": 14500.0,
                "vat_amount": 0.0,
                "grand_total": 14500.0,
                "status": "จัดส่งแล้ว / รอชำระเงิน",
                "is_stock_deducted": True,
                "void_reason": None,
                "created_by": "U-004",
                "issue_date": date(2026, 10, 29),
                "created_at": _bkk_created_utc(2026, 10, 29, 14, 30),
                "items": [
                    ("SKU-A01", 25, 580.0),
                ],
            },
            {
                "doc_id": "RE-2026-016",
                "workflow_step": 4,
                "doc_type_code": "RE",
                "ref_doc_id": "DO-2026-036",
                "customer_id": "CUST-011",
                "vat_condition": "vat_out",
                "flow_condition": "ship_first",
                "subtotal": 11600.0,
                "vat_amount": 812.0,
                "grand_total": 12412.0,
                "status": "เสร็จสิ้น",
                "is_stock_deducted": False,
                "void_reason": None,
                "created_by": "U-003",
                "issue_date": date(2026, 10, 28),
                "created_at": _bkk_created_utc(2026, 10, 28, 15, 0),
                "items": [
                    ("SKU-A01", 20, 580.0),
                ],
            },
            {
                "doc_id": "RE-2026-015",
                "workflow_step": 4,
                "doc_type_code": "RE",
                "ref_doc_id": "DO-2026-035",
                "customer_id": "CUST-012",
                "vat_condition": "no_vat",
                "flow_condition": "ship_first",
                "subtotal": 23200.0,
                "vat_amount": 0.0,
                "grand_total": 23200.0,
                "status": "เสร็จสิ้น",
                "is_stock_deducted": False,
                "void_reason": None,
                "created_by": "U-003",
                "issue_date": date(2026, 10, 28),
                "created_at": _bkk_created_utc(2026, 10, 28, 13, 0),
                "items": [
                    ("SKU-A01", 40, 580.0),
                ],
            },
            {
                "doc_id": "INV-2026-001",
                "workflow_step": 2,
                "doc_type_code": "INV",
                "ref_doc_id": "QT-2026-075",
                "customer_id": "CUST-006",
                "vat_condition": "vat_out",
                "flow_condition": "pay_first",
                "subtotal": 5800.0,
                "vat_amount": 406.0,
                "grand_total": 6206.0,
                "status": "ยกเลิก",
                "is_stock_deducted": False,
                "void_reason": "ลูกค้าแจ้งระงับคำสั่งซื้อชั่วคราว คืนสต็อกเข้าคลัง",
                "created_by": "U-003",
                "issue_date": date(2026, 10, 28),
                "created_at": _bkk_created_utc(2026, 10, 28, 16, 20),
                "items": [
                    ("SKU-A01", 10, 580.0),
                ],
            },
            {
                "doc_id": "INV-2026-002B",
                "workflow_step": 2,
                "doc_type_code": "INV",
                "ref_doc_id": "QT-2026-080",
                "customer_id": "CUST-005",
                "vat_condition": "vat_in",
                "flow_condition": "ship_first",
                "subtotal": 10841.12,
                "vat_amount": 758.88,
                "grand_total": 11600.0,
                "status": "รอจัดส่ง (เครดิตส่งของก่อน)",
                "is_stock_deducted": True,
                "void_reason": None,
                "created_by": "U-003",
                "issue_date": date(2026, 10, 26),
                "created_at": _bkk_created_utc(2026, 10, 26, 10, 0),
                "items": [
                    ("SKU-A01", 20, 580.0),
                ],
            },
            {
                "doc_id": "RE-2026-014",
                "workflow_step": 4,
                "doc_type_code": "RE",
                "ref_doc_id": "DO-2026-034",
                "customer_id": "CUST-014",
                "vat_condition": "vat_out",
                "flow_condition": "ship_first",
                "subtotal": 6750.0,
                "vat_amount": 472.5,
                "grand_total": 7222.5,
                "status": "เสร็จสิ้น",
                "is_stock_deducted": False,
                "void_reason": None,
                "created_by": "U-003",
                "issue_date": date(2026, 10, 25),
                "created_at": _bkk_created_utc(2026, 10, 25, 15, 0),
                "items": [
                    ("SKU-D03", 50, 135.0),
                ],
            },
            {
                "doc_id": "RE-2026-013",
                "workflow_step": 4,
                "doc_type_code": "RE",
                "ref_doc_id": "DO-2026-033",
                "customer_id": "CUST-015",
                "vat_condition": "vat_in",
                "flow_condition": "ship_first",
                "subtotal": 17943.93,
                "vat_amount": 1256.07,
                "grand_total": 19200.0,
                "status": "เสร็จสิ้น",
                "is_stock_deducted": False,
                "void_reason": None,
                "created_by": "U-003",
                "issue_date": date(2026, 10, 25),
                "created_at": _bkk_created_utc(2026, 10, 25, 14, 0),
                "items": [
                    ("SKU-C09", 20, 960.0),
                ],
            },
            {
                "doc_id": "RE-2026-012",
                "workflow_step": 4,
                "doc_type_code": "RE",
                "ref_doc_id": "DO-2026-032",
                "customer_id": "CUST-016",
                "vat_condition": "no_vat",
                "flow_condition": "ship_first",
                "subtotal": 6400.0,
                "vat_amount": 0.0,
                "grand_total": 6400.0,
                "status": "เสร็จสิ้น",
                "is_stock_deducted": False,
                "void_reason": None,
                "created_by": "U-003",
                "issue_date": date(2026, 10, 25),
                "created_at": _bkk_created_utc(2026, 10, 25, 11, 0),
                "items": [
                    ("SKU-C05", 20, 320.0),
                ],
            },
            {
                "doc_id": "DO-2026-030",
                "workflow_step": 3,
                "doc_type_code": "DO",
                "ref_doc_id": "INV-2026-000A",
                "customer_id": "CUST-002",
                "vat_condition": "vat_in",
                "flow_condition": "ship_first",
                "subtotal": 8971.96,
                "vat_amount": 628.04,
                "grand_total": 9600.0,
                "status": "จัดส่งแล้ว / รอชำระเงิน",
                "is_stock_deducted": True,
                "void_reason": None,
                "created_by": "U-004",
                "issue_date": date(2026, 9, 22),
                "created_at": _bkk_created_utc(2026, 9, 22, 10, 30),
                "items": [
                    ("SKU-C09", 10, 960.0),
                ],
            },
        ]

        # 1. สร้างแถวเอกสารต้นทางย้อนหลัง (สถานะ 'ส่งต่อสเต็ปถัดไปแล้ว') ก่อน เพื่อให้ทุก ref_doc_id
        #    ผ่านกฎ Self-Referencing Foreign Key ของ PostgreSQL 17 อย่างสมบูรณ์ 100%
        active_doc_ids = {s["doc_id"] for s in seed_specs}
        inserted_parents: set[str] = set()
        for spec in seed_specs:
            parent_id = spec.get("ref_doc_id")
            if parent_id and parent_id not in active_doc_ids and parent_id not in inserted_parents:
                parent_type = parent_id.split("-")[0]
                parent_step = 1 if parent_type == "QT" else (2 if parent_type == "INV" else 3)
                parent_creator = "U-004" if parent_type == "DO" else "U-003"
                session.add(
                    Document(
                        doc_id=parent_id,
                        workflow_step=parent_step,
                        doc_type_code=parent_type,
                        ref_doc_id=None,
                        customer_id=spec["customer_id"],
                        vat_condition=spec["vat_condition"],
                        flow_condition=spec["flow_condition"],
                        subtotal=spec["subtotal"],
                        vat_amount=spec["vat_amount"],
                        grand_total=spec["grand_total"],
                        status=SUPERSEDED_DOC_STATUS,
                        is_stock_deducted=False,
                        void_reason=None,
                        created_by=parent_creator,
                        issue_date=spec["issue_date"],
                        created_at=spec["created_at"],
                    )
                )
                inserted_parents.add(parent_id)
        session.flush()

        # 2. เพิ่มเอกสารปัจจุบันทั้ง 21 รายการและรายการสินค้าย่อย (document_items)
        for spec in seed_specs:
            item_tuples = spec.pop("items")
            doc_obj = Document(**spec)
            session.add(doc_obj)
            session.flush()
            for sku_id, qty, price in item_tuples:
                session.add(
                    DocumentItem(
                        doc_id=doc_obj.doc_id,
                        sku_id=sku_id,
                        quantity=qty,
                        unit_price=price,
                        line_total=round(qty * price, 2),
                    )
                )

        session.commit()
