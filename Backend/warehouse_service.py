from datetime import datetime, timedelta, timezone
from sqlmodel import Session, select

from database import MonthlyStockBalance, Product, StockMovement, engine, get_utc_now

BKK_TZ = timezone(timedelta(hours=7))

THAI_SHORT_MONTHS = [
    "ม.ค.",
    "ก.พ.",
    "มี.ค.",
    "เม.ย.",
    "พ.ค.",
    "มิ.ย.",
    "ก.ค.",
    "ส.ค.",
    "ก.ย.",
    "ต.ค.",
    "พ.ย.",
    "ธ.ค.",
]

MOVEMENT_TYPE_LABELS = {
    "STOCK_IN": "รับเข้าคลัง",
    "STOCK_OUT": "ตัดสต็อกขาย",
    "VOID_RETURN": "คืนสต็อก (Void)",
    "ADJUST_ADD": "ปรับเพิ่มสต็อก (แก้ไข)",
    "ADJUST_SUBTRACT": "ปรับลดสต็อก (แก้ไข)",
    "CLAIM_RESTOCK": "คืนสต็อกเคลม",
    "CLAIM_DAMAGED": "ตัดสต็อกเคลม (ของเสีย)",
}

MOVEMENT_DEFAULT_REF = {
    "STOCK_IN": "STOCK-IN",
    "STOCK_OUT": "SALES-OUT",
    "VOID_RETURN": "VOID",
    "ADJUST_ADD": "ADJ-CHECK",
    "ADJUST_SUBTRACT": "ADJ-CHECK",
    "CLAIM_RESTOCK": "CLAIM",
    "CLAIM_DAMAGED": "CLAIM",
}


def _to_bkk_datetime(dt: datetime | None) -> datetime:
    if dt is None:
        return datetime.now(BKK_TZ)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(BKK_TZ)


def format_thai_date_parts(dt: datetime | None) -> tuple[str, str, str]:
    """คืนค่า (date_str, time_str, month_str) เช่น ('14 พ.ย. 2026', '16:10', 'พ.ย. 2026')"""
    local_dt = _to_bkk_datetime(dt)
    month_name = THAI_SHORT_MONTHS[local_dt.month - 1]
    date_str = f"{local_dt.day} {month_name} {local_dt.year}"
    time_str = f"{local_dt.hour:02d}:{local_dt.minute:02d}"
    month_str = f"{month_name} {local_dt.year}"
    return date_str, time_str, month_str


def _bkk_dt(year: int, month: int, day: int, hour: int = 9, minute: int = 0) -> datetime:
    """สร้าง UTC datetime จากวันเวลาไทย (GMT+7) สำหรับ Seed ข้อมูลตั้งต้น"""
    return datetime(year, month, day, hour, minute, tzinfo=BKK_TZ).astimezone(timezone.utc)


def serialize_product(product: Product) -> dict:
    """แปลงข้อมูล Product จากตาราง products ใน database.py ให้พร้อมใช้งานกับ Frontend"""
    updated_date, _, updated_month = format_thai_date_parts(product.updated_at)
    return {
        "id": product.sku_id,
        "sku_id": product.sku_id,
        "name": product.product_name,
        "product_name": product.product_name,
        "category": product.category,
        "unit": product.unit,
        "price": product.unit_price,
        "unit_price": product.unit_price,
        "stock": product.stock_qty,
        "stock_qty": product.stock_qty,
        "min": product.min_reorder_qty,
        "min_reorder_qty": product.min_reorder_qty,
        "damaged": product.damaged_qty,
        "damaged_qty": product.damaged_qty,
        "updatedDate": updated_date,
        "month": updated_month,
    }


def serialize_stock_movement(movement: StockMovement, product_name: str = "") -> dict:
    """แปลงข้อมูล StockMovement จากตาราง stock_movements ใน database.py ให้พร้อมใช้งานกับ Frontend"""
    date_str, time_str, month_str = format_thai_date_parts(movement.created_at)
    return {
        "id": f"LOG-{movement.log_id}",
        "log_id": movement.log_id,
        "date": date_str,
        "time": time_str,
        "month": month_str,
        "movement_type": movement.movement_type,
        "type": MOVEMENT_TYPE_LABELS.get(movement.movement_type, movement.movement_type),
        "sku": movement.sku_id,
        "sku_id": movement.sku_id,
        "productName": product_name or movement.sku_id,
        "qty": movement.change_qty,
        "change_qty": movement.change_qty,
        "ref": movement.ref_doc_id or MOVEMENT_DEFAULT_REF.get(movement.movement_type, ""),
        "ref_doc_id": movement.ref_doc_id,
        "actor": movement.checker_name,
        "checker_name": movement.checker_name,
        "performed_by": movement.performed_by,
        "note": movement.note,
    }


def seed_initial_products():
    """เพิ่มข้อมูลสินค้าเครื่องเขียนตั้งต้น 18 รายการ ลงตาราง products อัตโนมัติ"""
    with Session(engine) as session:
        existing_prod = session.exec(select(Product)).first()
        if existing_prod:
            return

        default_products = [
            Product(sku_id="SKU-A01", product_name="กระดาษ A4 Double A 80 แกรม", category="กระดาษสำนักงาน", unit="กล่อง", unit_price=580, stock_qty=45, min_reorder_qty=15, damaged_qty=0, updated_at=_bkk_dt(2026, 11, 14, 14, 20)),
            Product(sku_id="SKU-A02", product_name="กระดาษโน้ตกาว 3x3 นิ้ว สีพาสเทล", category="กระดาษสำนักงาน", unit="แพ็ค", unit_price=240, stock_qty=28, min_reorder_qty=10, damaged_qty=1, updated_at=_bkk_dt(2026, 11, 13, 11, 0)),
            Product(sku_id="SKU-A03", product_name="กระดาษถ่ายเอกสาร A3 Idea Work 80 แกรม", category="กระดาษสำนักงาน", unit="กล่อง", unit_price=980, stock_qty=18, min_reorder_qty=10, damaged_qty=0, updated_at=_bkk_dt(2026, 11, 12, 13, 20)),
            Product(sku_id="SKU-A04", product_name="สมุดรายงานมีเส้น A4 ตราช้าง (แพ็ค 12 เล่ม)", category="กระดาษสำนักงาน", unit="แพ็ค", unit_price=420, stock_qty=34, min_reorder_qty=12, damaged_qty=0, updated_at=_bkk_dt(2026, 11, 11, 10, 30)),
            Product(sku_id="SKU-A05", product_name="กระดาษความร้อนสลิปใบเสร็จ 80x80 มม.", category="กระดาษสำนักงาน", unit="กล่อง", unit_price=1150, stock_qty=7, min_reorder_qty=10, damaged_qty=0, updated_at=_bkk_dt(2026, 11, 10, 16, 10)),
            Product(sku_id="SKU-B12", product_name="แฟ้มสันกว้าง ตราช้าง 120F A4", category="แฟ้มและอุปกรณ์", unit="โหล", unit_price=720, stock_qty=8, min_reorder_qty=15, damaged_qty=0, updated_at=_bkk_dt(2026, 11, 14, 14, 20)),
            Product(sku_id="SKU-B15", product_name="ซองพลาสติกใส A4 11 รู (แพ็ค 100 ซอง)", category="แฟ้มและอุปกรณ์", unit="แพ็ค", unit_price=150, stock_qty=12, min_reorder_qty=20, damaged_qty=2, updated_at=_bkk_dt(2026, 11, 12, 16, 15)),
            Product(sku_id="SKU-B18", product_name="แฟ้มซองพลาสติกสอด A4 คละสี (แพ็ค 24 ซอง)", category="แฟ้มและอุปกรณ์", unit="แพ็ค", unit_price=180, stock_qty=55, min_reorder_qty=15, damaged_qty=0, updated_at=_bkk_dt(2026, 11, 10, 14, 0)),
            Product(sku_id="SKU-B20", product_name="กล่องใส่เอกสารพับได้ ตราช้าง สีดำ", category="แฟ้มและอุปกรณ์", unit="แพ็ค", unit_price=490, stock_qty=22, min_reorder_qty=10, damaged_qty=0, updated_at=_bkk_dt(2026, 10, 28, 10, 0)),
            Product(sku_id="SKU-C05", product_name="ปากกาลูกลื่น Quantum 0.5 น้ำเงิน (กล่อง 50 ด้าม)", category="เครื่องเขียน", unit="กล่อง", unit_price=320, stock_qty=120, min_reorder_qty=25, damaged_qty=0, updated_at=_bkk_dt(2026, 11, 13, 10, 5)),
            Product(sku_id="SKU-C06", product_name="ปากกาลูกลื่น Lancer 0.5 แดง (กล่อง 50 ด้าม)", category="เครื่องเขียน", unit="กล่อง", unit_price=290, stock_qty=65, min_reorder_qty=20, damaged_qty=0, updated_at=_bkk_dt(2026, 11, 13, 9, 45)),
            Product(sku_id="SKU-C09", product_name="ปากกาไวท์บอร์ด Pilot 4 สี (แพ็ค 12 เซ็ต)", category="เครื่องเขียน", unit="แพ็ค", unit_price=960, stock_qty=6, min_reorder_qty=12, damaged_qty=0, updated_at=_bkk_dt(2026, 10, 25, 13, 45)),
            Product(sku_id="SKU-C11", product_name="ปากกาเน้นข้อความ Stabilo Boss พาสเทล", category="เครื่องเขียน", unit="กล่อง", unit_price=540, stock_qty=30, min_reorder_qty=10, damaged_qty=0, updated_at=_bkk_dt(2026, 11, 11, 11, 0)),
            Product(sku_id="SKU-C14", product_name="น้ำยาลบคำผิด Pentel หัวเข็ม (แพ็ค 12 ชิ้น)", category="เครื่องเขียน", unit="แพ็ค", unit_price=620, stock_qty=11, min_reorder_qty=15, damaged_qty=1, updated_at=_bkk_dt(2026, 11, 10, 11, 0)),
            Product(sku_id="SKU-D03", product_name="เทปใสปิดกล่อง OPP 2 นิ้ว x 45 หลา", category="วัสดุสำนักงาน", unit="แพ็ค", unit_price=135, stock_qty=64, min_reorder_qty=20, damaged_qty=0, updated_at=_bkk_dt(2026, 11, 11, 11, 10)),
            Product(sku_id="SKU-D08", product_name="ลวดเย็บกระดาษ MAX เบอร์ 10-1M (กล่องใหญ่)", category="วัสดุสำนักงาน", unit="กล่อง", unit_price=290, stock_qty=9, min_reorder_qty=15, damaged_qty=0, updated_at=_bkk_dt(2026, 10, 28, 11, 0)),
            Product(sku_id="SKU-D10", product_name="เครื่องเย็บกระดาษ MAX HD-10D คละสี (แพ็ค 10 ตัว)", category="วัสดุสำนักงาน", unit="แพ็ค", unit_price=850, stock_qty=25, min_reorder_qty=8, damaged_qty=0, updated_at=_bkk_dt(2026, 11, 12, 15, 0)),
            Product(sku_id="SKU-D12", product_name="คลิปดำ 2 ขา ตราม้า เบอร์ 112 (กล่องใหญ่)", category="วัสดุสำนักงาน", unit="กล่อง", unit_price=210, stock_qty=48, min_reorder_qty=15, damaged_qty=0, updated_at=_bkk_dt(2026, 11, 14, 9, 30)),
        ]
        session.add_all(default_products)
        session.commit()


def seed_initial_stock_movements():
    """เพิ่มประวัติความเคลื่อนไหวสต็อกตั้งต้น 18 รายการ (เรียกหลัง seed_initial_documents เพื่อให้ ref_doc_id ผ่าน Foreign Key บน PostgreSQL)"""
    with Session(engine) as session:
        existing_log = session.exec(select(StockMovement)).first()
        if existing_log:
            return

        # เรียงจากเก่าไปใหม่เพื่อให้ Auto-increment log_id รันตามลำดับเวลาจริง
        default_logs = [
            StockMovement(sku_id="SKU-C09", movement_type="STOCK_OUT", change_qty=-20, ref_doc_id=None, checker_name="พี่นนท์", performed_by="U-003", note="ตัดสต็อกขายให้โรงเรียนขจรเกียรติศึกษา", created_at=_bkk_dt(2026, 10, 25, 13, 45)),
            StockMovement(sku_id="SKU-A01", movement_type="STOCK_IN", change_qty=60, ref_doc_id=None, checker_name="พี่ณรงค์", performed_by="U-004", note="รับสินค้าเข้าคลังประจำเดือนตุลาคม (PO-IN-079)", created_at=_bkk_dt(2026, 10, 28, 9, 30)),
            StockMovement(sku_id="SKU-A01", movement_type="VOID_RETURN", change_qty=10, ref_doc_id="INV-2026-001", checker_name="พี่นนท์", performed_by="U-003", note="ลูกค้าแจ้งระงับคำสั่งซื้อชั่วคราว คืนสต็อกเข้าคลัง", created_at=_bkk_dt(2026, 10, 28, 16, 20)),
            StockMovement(sku_id="SKU-B12", movement_type="VOID_RETURN", change_qty=12, ref_doc_id="INV-2026-002", checker_name="พี่นนท์", performed_by="U-003", note="ลูกค้าขอเปลี่ยนขนาดแฟ้ม ดึงสต็อกคืนคลัง", created_at=_bkk_dt(2026, 11, 10, 11, 15)),
            StockMovement(sku_id="SKU-B18", movement_type="ADJUST_ADD", change_qty=5, ref_doc_id=None, checker_name="พี่ณรงค์", performed_by="U-004", note="ตรวจนับสต็อกจริงพบของเกินจากที่คีย์รับเข้าขาดไว้ 5 แพ็ค", created_at=_bkk_dt(2026, 11, 10, 14, 0)),
            StockMovement(sku_id="SKU-D03", movement_type="STOCK_IN", change_qty=40, ref_doc_id=None, checker_name="พี่ณรงค์", performed_by="U-004", note="รับสินค้าเข้าคลังจากซัพพลายเออร์ (PO-IN-085)", created_at=_bkk_dt(2026, 11, 11, 11, 10)),
            StockMovement(sku_id="SKU-D10", movement_type="CLAIM_RESTOCK", change_qty=3, ref_doc_id=None, checker_name="พี่ณรงค์", performed_by="U-004", note="ลูกค้าขอเปลี่ยนสี สภาพกล่องสมบูรณ์คืนเข้าสต็อกพร้อมขาย", created_at=_bkk_dt(2026, 11, 11, 15, 0)),
            StockMovement(sku_id="SKU-A01", movement_type="STOCK_OUT", change_qty=-25, ref_doc_id="INV-2026-005", checker_name="พี่นนท์", performed_by="U-003", note="ตัดสต็อกตามใบแจ้งหนี้ INV-2026-005", created_at=_bkk_dt(2026, 11, 12, 10, 30)),
            StockMovement(sku_id="SKU-A03", movement_type="STOCK_OUT", change_qty=-20, ref_doc_id="INV-2026-004", checker_name="พี่นนท์", performed_by="U-003", note="ตัดสต็อกตามใบแจ้งหนี้ INV-2026-004", created_at=_bkk_dt(2026, 11, 12, 13, 20)),
            StockMovement(sku_id="SKU-B15", movement_type="CLAIM_DAMAGED", change_qty=-2, ref_doc_id=None, checker_name="พี่ณรงค์", performed_by="U-004", note="ซองพลาสติกฉีกขาดจากการขนส่ง ตัดเป็นของเสีย", created_at=_bkk_dt(2026, 11, 12, 16, 15)),
            StockMovement(sku_id="SKU-C06", movement_type="STOCK_IN", change_qty=30, ref_doc_id=None, checker_name="พี่ณรงค์", performed_by="U-004", note="รับสินค้าเข้าคลังตามรอบสั่งซื้อปกติ (PO-IN-088)", created_at=_bkk_dt(2026, 11, 13, 9, 45)),
            StockMovement(sku_id="SKU-C05", movement_type="STOCK_IN", change_qty=50, ref_doc_id=None, checker_name="พี่ณรงค์", performed_by="U-004", note="รับสินค้าเข้าคลังตามรอบสั่งซื้อปกติ (PO-IN-088)", created_at=_bkk_dt(2026, 11, 13, 10, 5)),
            StockMovement(sku_id="SKU-A04", movement_type="STOCK_OUT", change_qty=-20, ref_doc_id="INV-2026-006", checker_name="พี่นนท์", performed_by="U-003", note="ตัดสต็อกตามใบแจ้งหนี้ INV-2026-006", created_at=_bkk_dt(2026, 11, 13, 15, 40)),
            StockMovement(sku_id="SKU-B12", movement_type="STOCK_OUT", change_qty=-10, ref_doc_id="INV-2026-006", checker_name="พี่นนท์", performed_by="U-003", note="ตัดสต็อกตามใบแจ้งหนี้ INV-2026-006", created_at=_bkk_dt(2026, 11, 13, 15, 41)),
            StockMovement(sku_id="SKU-C14", movement_type="ADJUST_SUBTRACT", change_qty=-2, ref_doc_id=None, checker_name="พี่ณรงค์", performed_by="U-004", note="ตรวจนับสต็อกประจำสัปดาห์พบคีย์รับเข้าเกิน 2 แพ็ค", created_at=_bkk_dt(2026, 11, 14, 11, 0)),
            StockMovement(sku_id="SKU-B12", movement_type="STOCK_OUT", change_qty=-5, ref_doc_id="INV-2026-008", checker_name="พี่นนท์", performed_by="U-003", note="ตัดสต็อกตามใบแจ้งหนี้ INV-2026-008", created_at=_bkk_dt(2026, 11, 14, 14, 20)),
            StockMovement(sku_id="SKU-A01", movement_type="STOCK_OUT", change_qty=-20, ref_doc_id="INV-2026-008", checker_name="พี่นนท์", performed_by="U-003", note="ตัดสต็อกตามใบแจ้งหนี้ INV-2026-008", created_at=_bkk_dt(2026, 11, 14, 14, 21)),
            StockMovement(sku_id="SKU-A05", movement_type="STOCK_OUT", change_qty=-10, ref_doc_id="INV-2026-007", checker_name="พี่นนท์", performed_by="U-003", note="ตัดสต็อกตามใบแจ้งหนี้ INV-2026-007", created_at=_bkk_dt(2026, 11, 14, 16, 10)),
        ]
        session.add_all(default_logs)
        session.commit()


def _iter_ym_range(start_ym: tuple[int, int], end_ym: tuple[int, int]) -> list[tuple[int, int]]:
    """สร้างรายการ (year, month) ต่อเนื่องตั้งแต่ start_ym ถึง end_ym"""
    res: list[tuple[int, int]] = []
    y, m = start_ym
    end_y, end_m = end_ym
    while (y, m) <= (end_y, end_m):
        res.append((y, m))
        if m == 12:
            y += 1
            m = 1
        else:
            m += 1
    return res


def sync_monthly_stock_balance(
    session: Session,
    sku_id: str,
    movement_dt: datetime | None = None,
) -> None:
    """อัปเดตตาราง monthly_stock_balances ของสินค้า sku_id และทำ Roll-Forward ไปยังเดือนถัดๆ ไปอัตโนมัติ
    เรียกใช้ภายใน Transaction เดียวกันทุกครั้งที่รับเข้า ตัดขาย ปรับสต็อก เคลม หรือ Void บิล
    """
    product = session.get(Product, sku_id)
    if not product:
        return

    movements = session.exec(
        select(StockMovement).where(StockMovement.sku_id == sku_id)
    ).all()
    existing_rows = session.exec(
        select(MonthlyStockBalance).where(MonthlyStockBalance.sku_id == sku_id)
    ).all()
    existing_map = {(r.year, r.month): r for r in existing_rows}

    mv_by_ym: dict[tuple[int, int], tuple[int, int]] = {}
    for mv in movements:
        local_dt = _to_bkk_datetime(mv.created_at)
        ym = (local_dt.year, local_dt.month)
        prev_in, prev_out = mv_by_ym.get(ym, (0, 0))
        if mv.change_qty > 0:
            mv_by_ym[ym] = (prev_in + mv.change_qty, prev_out)
        elif mv.change_qty < 0:
            mv_by_ym[ym] = (prev_in, prev_out + abs(mv.change_qty))

    target_dt = _to_bkk_datetime(movement_dt) if movement_dt else _to_bkk_datetime(None)
    anchor_yms = set(existing_map.keys()) | set(mv_by_ym.keys()) | {
        (2026, 9),
        (2026, 10),
        (2026, 11),
        (target_dt.year, target_dt.month),
    }
    min_ym = min(anchor_yms)
    max_ym = max(anchor_yms)
    timeline = _iter_ym_range(min_ym, max_ym)

    # คำนวณยอดคงเหลือปลายสุด (max_ym) จาก products.stock_qty แล้วย้อนหาต้นงวดเพื่อ Roll-Forward ให้ทุกเดือนตรงกัน 100%
    total_net_in_timeline = sum(
        mv_by_ym.get(ym, (0, 0))[0] - mv_by_ym.get(ym, (0, 0))[1] for ym in timeline
    )
    running_qty = int(product.stock_qty) - total_net_in_timeline
    now_utc = get_utc_now()

    for yr, mo in timeline:
        in_q, out_q = mv_by_ym.get((yr, mo), (0, 0))
        opening_q = running_qty
        closing_q = opening_q + in_q - out_q
        running_qty = closing_q

        row = existing_map.get((yr, mo))
        if row:
            row.opening_qty = opening_q
            row.in_qty = in_q
            row.out_qty = out_q
            row.closing_qty = closing_q
            row.updated_at = now_utc
            session.add(row)
        else:
            session.add(
                MonthlyStockBalance(
                    sku_id=sku_id,
                    year=yr,
                    month=mo,
                    opening_qty=opening_q,
                    in_qty=in_q,
                    out_qty=out_q,
                    closing_qty=closing_q,
                    updated_at=now_utc,
                )
            )


def seed_initial_monthly_stock_balances():
    """สร้างข้อมูลสรุปยอดสต็อกประจำเดือนตั้งต้นลงตาราง monthly_stock_balances อัตโนมัติหากยังว่าง"""
    with Session(engine) as session:
        existing = session.exec(select(MonthlyStockBalance)).first()
        if existing:
            return
        products = session.exec(select(Product).order_by(Product.sku_id)).all()
        for prod in products:
            sync_monthly_stock_balance(session, prod.sku_id, _bkk_dt(2026, 11, 14, 16, 10))
        session.commit()


def seed_initial_warehouse_data():
    seed_initial_products()
    seed_initial_stock_movements()
    seed_initial_monthly_stock_balances()
