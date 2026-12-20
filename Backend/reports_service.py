import csv
import io
from sqlmodel import Session, select

from dashboard_service import (
    PAID_STATUSES,
    UNPAID_STATUSES,
    build_dashboard_payload,
)
from database import Customer, Document, DocumentItem, Product, StockMovement, User
from document_service import SUPERSEDED_DOC_STATUS, serialize_document
from warehouse_service import serialize_product, serialize_stock_movement

VAT_LABELS = {
    "vat_out": "VAT นอก (7%)",
    "vat_in": "VAT ใน (7%)",
    "no_vat": "ไม่มี VAT (0%)",
}


def _get_inventory_status(stock_qty: int, min_qty: int) -> str:
    if stock_qty <= 0:
        return "หมดสต็อก"
    if stock_qty <= min_qty:
        return "ใกล้หมด"
    return "ปกติ"


def _matches_date_and_month(
    date_str: str | None,
    month_filter: str,
    date_filter: str,
    year_filter: str = "ALL",
) -> bool:
    if not date_str:
        return True
    match_year = year_filter == "ALL" or (year_filter in date_str)
    match_month = month_filter == "ALL" or (month_filter in date_str)
    match_date = date_filter == "ALL" or (date_str == date_filter)
    return match_year and match_month and match_date


def build_reports_payload(session: Session) -> dict:
    """ดึงและคำนวณข้อมูลทั้ง 6 รายงานจากตารางทั้ง 6 ใน database.py แบบ Real-time"""
    dash_payload = build_dashboard_payload(session)
    sales_series = dash_payload["salesSeries"]
    monthly_targets = dash_payload["monthlyTargets"]

    active_docs = session.exec(
        select(Document)
        .where(Document.status != SUPERSEDED_DOC_STATUS)
        .order_by(Document.issue_date.desc(), Document.created_at.desc())
    ).all()

    all_items = session.exec(select(DocumentItem).order_by(DocumentItem.item_id)).all()
    items_by_doc: dict[str, list[DocumentItem]] = {}
    for it in all_items:
        items_by_doc.setdefault(it.doc_id, []).append(it)

    customers = session.exec(select(Customer).order_by(Customer.customer_id)).all()
    customers_map = {c.customer_id: c for c in customers}

    users_map = {u.user_id: u.full_name for u in session.exec(select(User)).all()}

    products = session.exec(select(Product).order_by(Product.sku_id)).all()
    products_map = {p.sku_id: p for p in products}

    movements = session.exec(
        select(StockMovement).order_by(
            StockMovement.created_at.desc(),
            StockMovement.log_id.desc(),
        )
    ).all()

    # นับจำนวนสต็อกที่ดึงคืนจริงจาก stock_movements (VOID_RETURN) แยกตามเลขที่เอกสาร
    void_returned_qty_by_doc: dict[str, int] = {}
    for mv in movements:
        if mv.movement_type == "VOID_RETURN" and mv.ref_doc_id:
            void_returned_qty_by_doc[mv.ref_doc_id] = (
                void_returned_qty_by_doc.get(mv.ref_doc_id, 0) + abs(mv.change_qty)
            )

    serialized_docs = []
    for d in active_docs:
        s_doc = serialize_document(
            doc=d,
            items=items_by_doc.get(d.doc_id, []),
            customer=customers_map.get(d.customer_id),
            creator_name=users_map.get(d.created_by, d.created_by),
            products_map=products_map,
        )
        if d.status == "ยกเลิก":
            if d.doc_id in void_returned_qty_by_doc:
                s_doc["returnedStockQty"] = void_returned_qty_by_doc[d.doc_id]
            elif d.doc_type_code == "QT":
                s_doc["returnedStockQty"] = 0
            else:
                s_doc["returnedStockQty"] = sum(
                    it.quantity for it in items_by_doc.get(d.doc_id, [])
                )
        else:
            s_doc["returnedStockQty"] = 0
        serialized_docs.append(s_doc)

    serialized_movements = [
        serialize_stock_movement(
            mv, products_map[mv.sku_id].product_name if mv.sku_id in products_map else mv.sku_id
        )
        for mv in movements
    ]

    inventory_reorder_rows = []
    total_damaged_items = 0
    for p in products:
        s_prod = serialize_product(p)
        status = _get_inventory_status(p.stock_qty, p.min_reorder_qty)
        recommended_order = (
            max(p.min_reorder_qty * 2 - p.stock_qty, 10)
            if p.stock_qty <= p.min_reorder_qty
            else 0
        )
        total_value = round(p.stock_qty * p.unit_price, 2)
        total_damaged_items += int(p.damaged_qty or 0)
        inventory_reorder_rows.append(
            {
                **s_prod,
                "status": status,
                "recommendedOrder": recommended_order,
                "totalValue": total_value,
            }
        )

    serialized_customers = [
        {
            "id": c.customer_id,
            "customer_id": c.customer_id,
            "name": c.company_name,
            "company_name": c.company_name,
            "taxId": c.tax_id,
            "tax_id": c.tax_id,
            "vatCondition": c.vat_condition,
            "vat_condition": c.vat_condition,
        }
        for c in customers
    ]

    # รวบรวมรายการเดือนและวันที่ที่มีจริงในฐานข้อมูลสำหรับตัวกรอง Dropdown
    month_options = ["พ.ย. 2026", "ต.ค. 2026", "ก.ย. 2026"]
    for sd in serialized_docs:
        d_str = sd.get("date") or ""
        m_part = " ".join(d_str.split(" ")[1:])
        if m_part and m_part not in month_options:
            month_options.insert(0, m_part)
    for sm in serialized_movements:
        m_part = sm.get("month") or ""
        if m_part and m_part not in month_options:
            month_options.insert(0, m_part)

    date_options: list[str] = []
    for dt_candidate in (
        [d["date"] for d in serialized_docs]
        + [m["date"] for m in serialized_movements]
        + [i["updatedDate"] for i in inventory_reorder_rows]
    ):
        if dt_candidate and dt_candidate not in date_options:
            date_options.append(dt_candidate)

    return {
        "salesSeries": sales_series,
        "monthlyTargets": monthly_targets,
        "documents": serialized_docs,
        "stockMovements": serialized_movements,
        "inventoryReorderRows": inventory_reorder_rows,
        "customers": serialized_customers,
        "totalDamagedItems": total_damaged_items,
        "availableMonths": month_options,
        "availableDates": date_options,
    }


def _get_sales_by_year(row: dict, yr: str) -> float:
    if yr == "2026":
        return float(row.get("y2026", 0.0))
    if yr == "2025":
        return float(row.get("y2025", 0.0))
    if yr == "2024":
        return float(row.get("y2024", 0.0))
    return float(row.get("y2026", 0.0))


def generate_report_csv(
    session: Session,
    report_type: str,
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
) -> tuple[str, str]:
    """สร้างไฟล์ CSV พร้อม UTF-8 BOM (\ufeff) จากข้อมูลฐานข้อมูลจริง เพื่อให้เปิดใน Microsoft Excel ภาษาไทยไม่เพี้ยน"""
    data = build_reports_payload(session)
    sales_series = data["salesSeries"]
    monthly_targets = data["monthlyTargets"]
    docs = data["documents"]
    logs = data["stockMovements"]
    inv_rows = data["inventoryReorderRows"]
    customers = data["customers"]

    headers: list[str] = []
    rows: list[list] = []
    filename = "report_mangkang.csv"

    if report_type == "yoy_compare":
        prev_yr = "2025" if main_year == "2026" else "2024"
        next_yr = "2025" if main_year == "2024" else "2026"
        custom_target_row = (
            next((s for s in sales_series if s["name"] == custom_month), None)
            if (compare_basis == "custom" and custom_month and custom_month != "SAME")
            else None
        )
        custom_label = (
            f"เดือน {custom_month} ปี {compare_year}"
            if custom_target_row
            else f"เดือนเดียวกันปี {compare_year}"
        )
        basis_label_map = {
            "prev_year": f"เดือนเดียวกันปีก่อนหน้า (ปี {prev_yr})",
            "next_year": f"เดือนเดียวกันปีถัดไป (ปี {next_yr})",
            "mom": f"เดือนก่อนหน้า (ปี {main_year})",
            "target": f"เป้าหมายยอดขายปี {main_year}",
            "custom": custom_label,
            "yoy": f"เดือนเดียวกันปี {compare_year}",
        }
        basis_label = basis_label_map.get(compare_basis, basis_label_map["prev_year"])
        headers = [
            "เดือน",
            f"ฐานเปรียบเทียบ: {basis_label} (บาท)",
            f"ยอดขายจริงปี {main_year} (บาท)",
            "ผลต่าง เพิ่ม/ลด (บาท)",
            "อัตราการเปลี่ยนแปลง (%)",
        ]
        total_this = 0.0
        total_comp = 0.0
        for idx, m in enumerate(sales_series):
            if month_filter != "ALL" and not month_filter.startswith(m["name"]):
                continue
            main_val = _get_sales_by_year(m, main_year)
            prev_month_val = (
                _get_sales_by_year(sales_series[idx - 1], main_year)
                if idx > 0
                else _get_sales_by_year(m, prev_yr)
            )
            if compare_basis == "prev_year":
                comp_val = _get_sales_by_year(m, prev_yr)
            elif compare_basis == "next_year":
                comp_val = _get_sales_by_year(m, next_yr)
            elif compare_basis == "mom":
                comp_val = prev_month_val
            elif compare_basis == "target":
                comp_val = float(
                    monthly_targets.get("targetsByYear", {})
                    .get(main_year, {})
                    .get(m["name"], 100000)
                )
            elif custom_target_row is not None:
                comp_val = _get_sales_by_year(custom_target_row, compare_year)
            else:
                comp_val = _get_sales_by_year(m, compare_year)
            diff = round(main_val - comp_val, 2)
            pct = round((diff / (comp_val or 1.0)) * 100, 1)
            total_this += main_val
            total_comp += comp_val
            rows.append(
                [
                    m["name"],
                    comp_val,
                    main_val,
                    f"+{diff}" if diff >= 0 else diff,
                    f"{'+' if pct >= 0 else ''}{pct}%",
                ]
            )
        total_diff = round(total_this - total_comp, 2)
        total_pct = round((total_diff / (total_comp or 1.0)) * 100, 1)
        rows.append(
            [
                "รวมตามเงื่อนไขที่เลือก",
                round(total_comp, 2),
                round(total_this, 2),
                f"+{total_diff}" if total_diff >= 0 else total_diff,
                f"{'+' if total_pct >= 0 else ''}{total_pct}%",
            ]
        )
        filename = f"1_รายงานเปรียบเทียบยอดขาย_ปี{main_year}_{compare_basis}.csv"

    elif report_type == "sales_vat":
        valid_docs = [
            d
            for d in docs
            if d["status"] != "ยกเลิก"
            and d["docTypeCode"] != "QT"
            and (vat_filter == "ALL" or d["vatCondition"] == vat_filter)
            and _matches_date_and_month(d["date"], month_filter, date_filter, year_filter)
        ]
        headers = [
            "เลขที่เอกสาร",
            "วันที่",
            "ขั้นตอนเอกสาร",
            "ชื่อลูกค้า",
            "เลขผู้เสียภาษี",
            "เงื่อนไขภาษี",
            "มูลค่าสินค้า (บาท)",
            "ภาษีมูลค่าเพิ่ม 7% (บาท)",
            "ยอดรวมสุทธิ (บาท)",
            "สถานะ",
        ]
        sum_sub = 0.0
        sum_vat = 0.0
        sum_net = 0.0
        for d in valid_docs:
            sum_sub += float(d["subtotal"])
            sum_vat += float(d["vatAmount"])
            sum_net += float(d["amount"])
            rows.append(
                [
                    d["id"],
                    d["date"],
                    d["type"],
                    d["customer"],
                    d["taxId"] or "-",
                    VAT_LABELS.get(d["vatCondition"], d["vatCondition"]),
                    f"{float(d['subtotal']):.2f}",
                    f"{float(d['vatAmount']):.2f}",
                    f"{float(d['amount']):.2f}",
                    d["status"],
                ]
            )
        rows.append(
            [
                "รวมทั้งสิ้น",
                "",
                f"{len(valid_docs)} รายการ",
                "",
                "",
                "",
                f"{sum_sub:.2f}",
                f"{sum_vat:.2f}",
                f"{sum_net:.2f}",
                "",
            ]
        )
        filename = "2_รายงานสรุปยอดขายและภาษีขาย_Mangkang.csv"

    elif report_type == "stock_movement":
        filtered_logs = []
        for lg in logs:
            if not _matches_date_and_month(lg["date"], month_filter, date_filter, year_filter):
                continue
            if log_filter == "IN" and not (lg["qty"] > 0 and "คืน" not in lg["type"]):
                continue
            if log_filter == "OUT" and not (lg["qty"] < 0):
                continue
            if log_filter == "VOID" and "คืน" not in lg["type"]:
                continue
            filtered_logs.append(lg)

        headers = [
            "วันที่",
            "เวลา",
            "ประเภทรายการ",
            "รหัสสินค้า (SKU)",
            "ชื่อสินค้า",
            "จำนวนเปลี่ยนแปลง",
            "เหตุผล / รายละเอียด",
            "ผู้เช็คสต็อก / ผู้ทำรายการ",
            "เอกสารอ้างอิง",
        ]
        in_qty = sum(lg["qty"] for lg in filtered_logs if lg["qty"] > 0)
        out_qty = sum(abs(lg["qty"]) for lg in filtered_logs if lg["qty"] < 0)
        for lg in filtered_logs:
            rows.append(
                [
                    lg["date"],
                    lg["time"] or "-",
                    lg["type"],
                    lg["sku"],
                    lg["productName"],
                    f"+{lg['qty']}" if lg["qty"] > 0 else lg["qty"],
                    lg["note"] or "-",
                    lg["actor"],
                    lg["ref"],
                ]
            )
        rows.append(
            [
                "สรุปยอดรวม",
                "",
                f"รับเข้า +{in_qty} / จ่ายออก -{out_qty}",
                "",
                "",
                in_qty - out_qty,
                "",
                "",
                "",
            ]
        )
        filename = "3_รายงานความเคลื่อนไหวสต็อก_Mangkang.csv"

    elif report_type == "inventory_reorder":
        filtered_inv = [
            i
            for i in inv_rows
            if _matches_date_and_month(i["updatedDate"], month_filter, date_filter, year_filter)
            and (stock_filter != "LOW_ONLY" or i["status"] != "ปกติ")
        ]
        headers = [
            "รหัสสินค้า (SKU)",
            "ชื่อสินค้า",
            "หมวดหมู่",
            "วันที่อัปเดตล่าสุด",
            "คงเหลือปัจจุบัน",
            "จุดสั่งซื้อขั้นต่ำ (Min)",
            "สถานะสต็อก",
            "จำนวนแนะนำให้สั่งซื้อเพิ่ม",
            "มูลค่าคงคลังรวม (บาท)",
        ]
        total_val = sum(float(i["totalValue"]) for i in filtered_inv)
        low_cnt = sum(1 for i in filtered_inv if i["status"] != "ปกติ")
        for i in filtered_inv:
            rows.append(
                [
                    i["id"],
                    i["name"],
                    i["category"],
                    i["updatedDate"],
                    i["stock"],
                    i["min"],
                    i["status"],
                    i["recommendedOrder"],
                    f"{float(i['totalValue']):.2f}",
                ]
            )
        rows.append(
            [
                "รวมมูลค่าทั้งสิ้น",
                f"{len(filtered_inv)} รายการ",
                "",
                "",
                "",
                "",
                f"ต้องสั่งซื้อ {low_cnt} รายการ",
                "",
                f"{total_val:.2f}",
            ]
        )
        filename = "4_รายงานสต็อกและรายการสั่งซื้อเพิ่ม_Mangkang.csv"

    elif report_type == "customer_billing":
        headers = [
            "รหัสลูกค้า",
            "ชื่อบริษัท / หน่วยงาน",
            "เลขผู้เสียภาษี",
            "รูปแบบภาษี",
            "วันที่บิลล่าสุด",
            "จำนวนบิล",
            "ยอดรอชำระเงิน (สเต็ป 2-3)",
            "ยอดชำระเสร็จสิ้นแล้ว (สเต็ป 4)",
            "ยอดซื้อรวมทั้งหมด (บาท)",
        ]
        total_pending = 0.0
        total_paid = 0.0
        for c in customers:
            c_docs = [
                d
                for d in docs
                if d["customerId"] == c["id"]
                and d["status"] != "ยกเลิก"
                and _matches_date_and_month(d["date"], month_filter, date_filter, year_filter)
            ]
            pending_amt = sum(
                float(d["amount"]) for d in c_docs if d["status"] in UNPAID_STATUSES
            )
            paid_amt = sum(
                float(d["amount"]) for d in c_docs if d["status"] in PAID_STATUSES
            )
            latest_dt = c_docs[0]["date"] if c_docs else "-"
            total_pending += pending_amt
            total_paid += paid_amt
            rows.append(
                [
                    c["id"],
                    c["name"],
                    c["taxId"],
                    VAT_LABELS.get(c["vatCondition"], c["vatCondition"]),
                    latest_dt,
                    len(c_docs),
                    f"{pending_amt:.2f}",
                    f"{paid_amt:.2f}",
                    f"{(pending_amt + paid_amt):.2f}",
                ]
            )
        rows.append(
            [
                "รวมทุกบัญชีลูกค้า",
                "",
                "",
                "",
                "",
                "",
                f"{total_pending:.2f}",
                f"{total_paid:.2f}",
                f"{(total_pending + total_paid):.2f}",
            ]
        )
        filename = "5_รายงานยอดซื้อลูกค้าและค้างชำระ_Mangkang.csv"

    else:  # void_audit
        void_docs = [
            d
            for d in docs
            if d["status"] == "ยกเลิก"
            and _matches_date_and_month(d["date"], month_filter, date_filter, year_filter)
        ]
        headers = [
            "เลขที่เอกสารที่ยกเลิก",
            "วันที่ยกเลิก",
            "ประเภทเอกสารเดิม",
            "ลูกค้า",
            "ยอดเงินที่ยกเลิก (บาท)",
            "จำนวนสต็อกที่ดึงคืน",
            "สาเหตุการยกเลิก (Void Reason)",
            "ผู้ทำรายการ",
        ]
        total_void_amt = 0.0
        for d in void_docs:
            total_void_amt += float(d["amount"])
            rows.append(
                [
                    d["id"],
                    d["date"],
                    d["type"],
                    d["customer"],
                    f"{float(d['amount']):.2f}",
                    d.get("returnedStockQty", 0),
                    d.get("voidReason") or "ยกเลิกเอกสาร",
                    d["createdBy"],
                ]
            )
        rows.append(
            [
                "รวมยอดยกเลิก",
                f"{len(void_docs)} บิล",
                "",
                "",
                f"{total_void_amt:.2f}",
                "",
                "",
                "",
            ]
        )
        filename = "6_รายงานตรวจสอบการยกเลิกบิล_VoidAudit.csv"

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    writer.writerows(rows)
    csv_with_bom = "\ufeff" + buf.getvalue()
    return filename, csv_with_bom
