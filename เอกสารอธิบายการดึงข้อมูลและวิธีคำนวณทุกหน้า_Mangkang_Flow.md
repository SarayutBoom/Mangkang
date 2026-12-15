
# เอกสารอธิบายที่มาการดึงข้อมูล (Data Mapping) และสูตรการคำนวณทุกหน้าจอ
**ระบบจัดการสต็อกและเอกสารธุรกิจเครื่องเขียน Mangkang Flow (หจก. เจริญทรัพย์ มั่งคั่ง)**

> ผู้จัดทำ: นายสรายุทธ สิ่งประสงค์ | สถาปัตยกรรม: React (Frontend) + Nginx Reverse Proxy (:9000) + FastAPI / SQLModel + PostgreSQL 17

---

## 0. ภาพรวมการไหลของข้อมูล และแถบส่วนกลาง (Header & Sidebar)

เมื่อผู้ใช้เปิดเว็บผ่าน http://localhost:9000 ตัว Nginx Reverse Proxy จะแยกเส้นทางคำขอเป็น 2 ส่วน คือ หน้าเว็บ React (/) ส่งไปยัง app-frontend และคำขอดึงข้อมูล (/api/...) ส่งไปยัง app-backend (FastAPI พอร์ต 8000) ซึ่งใช้ SQLModel คิวรีข้อมูลจากฐานข้อมูล PostgreSQL 17 (app-db) ทั้ง 6 ตาราง ได้แก่ users, customers, products, documents, document_items และ stock_movements


| องค์ประกอบส่วนกลาง | เส้น API ที่ดึงข้อมูล | ตารางและคอลัมน์ใน DB | เงื่อนไขและวิธีคำนวณ |
| --- | --- | --- | --- |
| ป้ายตัวเลขแจ้งเตือนสีแดง<br>ข้างเมนู 'คลังสินค้า' (Sidebar) | GET /api/products | ตาราง products:<br>stock_qty, min_reorder_qty | นับจำนวนสินค้า (COUNT) ที่มี stock_qty <= min_reorder_qty หากมีมากกว่า 0 จะแสดงป้ายตัวเลขสีแดงเตือนทันที |
| เมนูด้านซ้ายตามสิทธิ์<br>(RBAC Navigation) | GET /api/auth/me<br>หรือ POST /api/auth/login | ตาราง users:<br>role | กรองเมนูตาม roleAccessMap:<br>- Admin: เห็นครบ 6 เมนู<br>- Executive: เห็นเมนู แดชบอร์ด และ รายงาน (แต่คลิกการ์ดเจาะดูเอกสาร/คลังแบบ Read-Only ได้)<br>- Sales: จัดการเอกสารธุรกิจ, ข้อมูลลูกค้า<br>- Warehouse: คลังสินค้า, จัดการเอกสารธุรกิจ (เฉพาะอนุมัติใบส่งของ) |
| กระดิ่งแจ้งเตือนมุมขวาบน<br>(Header Notification) | GET /api/products | ตาราง products:<br>product_name, stock_qty, min_reorder_qty, unit | คัดกรองเฉพาะสินค้าที่ stock_qty <= min_reorder_qty มาแสดงรายการเตือนพร้อมจำนวนคงเหลือ และคลิกเพื่อกระโดดไปหน้าคลังสินค้าได้ |
| ช่องค้นหาด่วนส่วนกลาง<br>(Header Global Search) | GET /api/documents<br>GET /api/products | documents (doc_id) + customers (company_name)<br>และ products (sku_id, product_name) | ค้นหาแบบ Substring (Case-insensitive) เทียบกับเลขเอกสาร ชื่อลูกค้า รหัส SKU และชื่อสินค้า (แสดงผลสูงสุดหมวดละ 3 รายการแรกตามสิทธิ์เมนู) |

---

## 1. หน้าเข้าสู่ระบบ (LoginView.jsx)

ทำหน้าที่ยืนยันตัวตนผู้ใช้งาน ตรวจสอบสถานะการระงับสิทธิ์ และสร้าง JWT Token สำหรับแนบไปกับทุกคำขอ API (Authorization: Bearer <token>)


| ส่วนการทำงาน / ปุ่มกด | เส้น API ที่เรียกใช้ | ตารางและคอลัมน์ใน DB | ตรรกะการตรวจสอบและวิธีคำนวณ |
| --- | --- | --- | --- |
| ปุ่ม 'เข้าสู่ระบบ'<br>(กรอกอีเมล + รหัสผ่าน) | POST /api/auth/login<br>(Backend/main.py &<br>Backend/auth.py) | ตาราง users:<br>user_id, full_name, email, password_hash, role, status | 1. แปลงอีเมลเป็นตัวพิมพ์เล็กและตัดช่องว่าง (email.strip().lower()) แล้ว SELECT จากตาราง users<br>2. นำรหัสผ่านที่กรอกมาคำนวณ Hash ด้วยอัลกอริทึม PBKDF2-HMAC-SHA256 (120,000 รอบ) ร่วมกับค่า Salt ที่เก็บใน password_hash แล้วเปรียบเทียบด้วย hmac.compare_digest<br>3. ตรวจสอบสถานะ: หาก users.status != 'ACTIVE' (เช่น 'SUSPENDED') จะคืนค่า HTTP 403 บล็อกการเข้าใช้งานทันที<br>4. หากผ่านทั้งหมด ระบบสร้าง JWT Token (HS256 อายุ 12 ชั่วโมง บรรจุ sub=user_id และ role) ส่งกลับให้ Frontend เก็บใน localStorage |
| ตรวจสอบเซสชันอัตโนมัติ<br>เมื่อรีเฟรชหน้าเว็บ | GET /api/auth/me | ตาราง users:<br>user_id, status, role | ถอดรหัสลายเซ็น JWT Token และตรวจวันหมดอายุ (exp) จากนั้นดึงแถวผู้ใช้ล่าสุดจากตาราง users อีกครั้ง หากบัญชีเพิ่งถูก Admin สั่งระงับ ระบบจะเตะออกและล้าง Token ทันที |

---

## 2. หน้าแดชบอร์ดผู้บริหาร (DashboardView.jsx)

หน้าแดชบอร์ดดึงข้อมูลผ่านเส้น GET /api/dashboard (ไฟล์ Backend/dashboard_service.py) ซึ่งประมวลผลสดจากตาราง documents, products และ stock_movements โดยเน้นแสดงตัวเลขสำหรับผู้บริหารและเปิดให้คลิกเจาะดูรายละเอียด (Drill-down) ในโหมดอ่านอย่างเดียว (Read-Only)


| ส่วนแสดงผลบนแดชบอร์ด | ตารางและคอลัมน์ที่ใช้ | เงื่อนไขการคัดกรอง (Filter) | สูตรและวิธีการคำนวณอย่างละเอียด |
| --- | --- | --- | --- |
| การ์ดที่ 1:<br>ยอดขายสะสมประจำปี<br>(เลือกปี 2026 / 2025 / 2024) | ตาราง documents:<br>issue_date,<br>grand_total,<br>status | 1. status != 'ส่งต่อสเต็ปถัดไปแล้ว' (ไม่นับบิลต้นทางที่ถูกแปลงสเต็ปแล้ว เพื่อกันยอดซ้ำ)<br>2. status IN ('เสร็จสิ้น', 'ชำระเงินแล้ว / รอคลังจัดส่ง') คือต้องยืนยันการรับเงินแล้วเท่านั้น!<br>3. แยกปีและเดือนจากคอลัมน์ issue_date (วันที่หน้าบิลจริง) | • ยอดขายแต่ละเดือน = ฐานยอดขายย้อนหลังก่อนขึ้นระบบ (HISTORICAL_ARCHIVE_SALES) + SUM(documents.grand_total) ของบิลที่ชำระเงินแล้วในเดือน/ปีนั้น<br>• ยอดขายสะสมประจำปี = SUM(ยอดขายรายเดือนทุกเดือนในปีที่เลือก)<br>• ทันทีที่มีการออก 'ใบเสร็จรับเงิน (RE)' ใบใหม่ในระบบ ยอดการ์ดนี้และกราฟจะบวกเพิ่มขึ้นทันทีตาม grand_total |
| การ์ดที่ 2:<br>ยอดรอรับชำระเงิน<br>(กรอง 'รวมทั้งหมด' หรือ<br>เลือกแยกตามเดือนได้) | ตาราง documents:<br>doc_id, issue_date,<br>grand_total, status | status IN (<br>- 'รอชำระเงิน (ก่อนส่งของ)',<br>- 'รอจัดส่ง (เครดิตส่งของก่อน)',<br>- 'รอจัดส่ง',<br>- 'จัดส่งแล้ว / รอชำระเงิน'<br>)<br>(ไม่รวมใบเสนอราคา QT และบิลที่ยกเลิก) | • ตัวเลือกเดือนใน Dropdown สร้างอัตโนมัติจากเดือน/ปีของ documents.issue_date<br>• ยอดเงินรอรับชำระ = SUM(documents.grand_total) ของบิลค้างชำระตามเดือนที่เลือก (หรือรวมทุกเดือน)<br>• จำนวนบิลค้างชำระ = COUNT(บิลที่ผ่านเงื่อนไข) |
| การ์ดที่ 3:<br>เอกสารรอดำเนินการ | ตาราง documents:<br>doc_id, status | status NOT IN ('เสร็จสิ้น', 'ยกเลิก', 'ส่งต่อสเต็ปถัดไปแล้ว') | • นับจำนวนเอกสารทั้งหมดที่ยังอยู่ในระหว่างขั้นตอนที่ 1–3 (เช่น ใบเสนอราคารอตัดสินใจ, ใบแจ้งหนี้รอรับเงิน/รอส่งของ, ใบเสร็จรอคลังจัดส่ง, ใบส่งของรอเก็บเงิน) |
| การ์ดที่ 4 & ตารางซ้ายล่าง:<br>สินค้าใกล้หมดสต็อก | ตาราง products:<br>sku_id, product_name,<br>stock_qty,<br>min_reorder_qty, unit | products.stock_qty <= products.min_reorder_qty | • การ์ดด้านบนแสดงจำนวนรายการทั้งหมดที่เข้าเงื่อนไข COUNT(*)<br>• ตารางมุมซ้ายล่างแสดง 5 รายการแรก เปรียบเทียบคอลัมน์ คงเหลือ (stock_qty) เทียบกับ ขั้นต่ำ (min_reorder_qty) |
| กล่องเปรียบเทียบยอดขาย<br>ข้ามปี (ย้อนหลัง 3 ปี)<br>และกราฟแท่ง 6 เดือนล่าสุด | ตาราง documents<br>(ยอดขายรายเดือน)<br>+ ไฟล์เป้าหมาย<br>monthly_targets.json | เลือกเดือน/ปีตั้งต้นฝั่งซ้าย (baseAmount) เทียบกับตัวเปรียบเทียบ 5 โหมด (compareAmount): ปีก่อนหน้า, ปีถัดไป, เดือนก่อนหน้า, เป้าหมาย, หรือจับคู่เดือน/ปีเอง | • ผลต่างจำนวนเงิน (บาท):<br>  diffBaht = baseAmount - compareAmount<br>• อัตราการเติบโต (%):<br>  diffPercent = ((baseAmount - compareAmount) / compareAmount) × 100 (ปัดทศนิยม 1 ตำแหน่ง)<br>• กราฟแท่งดึงข้อมูล 6 เดือนล่าสุดของปีที่เลือกมาพล็อตคู่กับค่าเปรียบเทียบตามโหมดที่เลือก |
| ปุ่ม 'ตั้งค่าเป้าหมาย'<br>(TargetSettingsModal) | PUT /api/dashboard/targets<br>+ ตาราง users (full_name, role) | จำกัดสิทธิ์เฉพาะ Executive และ Admin (Role อื่นได้ HTTP 403) | • บันทึกเป้ารายเดือนแยกตามปี พร้อมหมายเหตุที่มา ชื่อผู้บันทึก และวันที่อัปเดต<br>• ปุ่มช่วยคำนวณอัตโนมัติ (+10% / +15% จากปีก่อน):<br>  เป้าเดือนนั้น = ROUND((ยอดขายจริงปีก่อน × (1 + pct/100)) / 1000) × 1000 |
| กราฟเส้น 'ความเคลื่อนไหวสต็อก'<br>และรายการล่าสุด 5 รายการ | ตาราง stock_movements<br>JOIN products (product_name) | แปลง created_at เป็นเวลาไทย (GMT+7) จัดกลุ่มตามวันที่ (สำหรับกราฟเส้น 10 วันล่าสุด) และดึง 5 แถวล่าสุดสำหรับกล่องขวาล่าง | ในแต่ละวันคำนวณแยกเป็น 3 เส้น:<br>1. รับเข้า = SUM(change_qty) เมื่อ change_qty > 0 และไม่ใช่การคืนสต็อก (STOCK_IN, ADJUST_ADD)<br>2. เบิกออก = SUM(ABS(change_qty)) เมื่อ change_qty < 0 (STOCK_OUT, ADJUST_SUBTRACT, CLAIM_DAMAGED)<br>3. คืนสต็อก = SUM(ABS(change_qty)) เมื่อ movement_type IN ('VOID_RETURN', 'CLAIM_RESTOCK') |

---

## 3. หน้าจัดการเอกสารธุรกิจ 4 ขั้นตอน (SalesView.jsx)

เป็นหัวใจหลักของกระบวนการขาย เชื่อมต่อ 5 ตารางพร้อมกัน (documents, document_items, customers, products, stock_movements) ผ่าน API ทั้ง 4 เส้น ได้แก่ GET /api/documents, POST /api/documents, POST /api/documents/{id}/advance และ POST /api/documents/{id}/void

### 3.1 สูตรการคำนวณภาษีมูลค่าเพิ่ม 3 รูปแบบ และการทำ VAT Snapshot


> **หลักการ VAT Snapshot ณ วันออกเอกสาร:** เมื่อสร้างเอกสาร ระบบจะคัดลอกค่า customers.vat_condition ของลูกค้าในขณะนั้นมาบันทึกลงคอลัมน์ documents.vat_condition ทันที เพื่อป้องกันไม่ให้บิลเก่าในอดีตยอดเพี้ยนหากลูกค้ามีการเปลี่ยนเงื่อนไขภาษีในภายหลัง โดยคำนวณจากยอดรวมราคาสินค้าตั้งต้น raw_total = SUM(quantity × unit_price) ดังนี้:


| รูปแบบภาษี (vat_condition) | มูลค่าก่อนภาษี (subtotal) | ภาษีมูลค่าเพิ่ม 7% (vat_amount) | ยอดรวมสุทธิ (grand_total) |
| --- | --- | --- | --- |
| 1. VAT นอก 7%<br>(vat_out) | subtotal = ROUND(raw_total, 2) | vat_amount = ROUND(subtotal × 0.07, 2) | grand_total = ROUND(subtotal + vat_amount, 2) |
| 2. VAT ใน 7%<br>(vat_in - ราคารวมภาษีแล้ว) | subtotal = ROUND(raw_total / 1.07, 2) | vat_amount = ROUND(raw_total - subtotal, 2) | grand_total = ROUND(raw_total, 2) |
| 3. ไม่มี VAT 0%<br>(no_vat) | subtotal = ROUND(raw_total, 2) | vat_amount = 0.00 | grand_total = ROUND(raw_total, 2) |

### 3.2 การดึงข้อมูลและกลไกของแต่ละปุ่มในหน้าจัดการเอกสารธุรกิจ


| ฟังก์ชัน / ปุ่มกด | เส้น API & สิทธิ์ RBAC | ตารางที่อ่าน/เขียนใน DB | ขั้นตอนการประมวลผลและการคำนวณสต็อก |
| --- | --- | --- | --- |
| ตารางรายการเอกสาร<br>และตัวกรอง เดือน/วันที่ | GET /api/documents<br>(ทุก Role ที่ล็อกอิน;<br>Executive ดูแบบ Read-Only) | อ่านจาก documents<br>JOIN document_items,<br>customers, products, users | ดึงเฉพาะเอกสารที่ status != 'ส่งต่อสเต็ปถัดไปแล้ว' เรียงตาม issue_date ล่าสุดขึ้นก่อน พร้อมแปลงวันที่ ISO (YYYY-MM-DD) เป็นวันที่ไทย (เช่น '15 พ.ย. 2026') เพื่อใช้กรองรายเดือน/รายวัน |
| ปุ่ม '+ ใบเสนอราคา (QT)'<br>(สเต็ปที่ 1) | POST /api/documents<br>(เฉพาะ Sales, Admin) | เขียนลง documents,<br>document_items<br>(อ่านราคาจาก products) | รันเลขเอกสาร QT-YYYY-NNN อัตโนมัติ, ตั้ง workflow_step = 1, status = 'รอการตัดสินใจ', is_stock_deducted = False (ยังไม่หักสต็อกสินค้าในคลัง) |
| ปุ่ม '+ ใบแจ้งหนี้ (INV)'<br>หรือกดส่งต่อจาก QT ➔ INV<br>(สเต็ปที่ 2 - จุดตัดสต็อก!) | POST /api/documents หรือ<br>POST /api/documents/{id}/advance<br>(เฉพาะ Sales, Admin) | เขียนลง documents,<br>document_items,<br>products, stock_movements | 1. รวมจำนวนที่ขอซื้อแยกตามรหัส SKU แล้วตรวจว่า products.stock_qty >= จำนวนที่ต้องใช้ (ถ้าไม่พอ คืน Error 400 ห้ามออกบิล)<br>2. หักสต็อกทันที: products.stock_qty = stock_qty - quantity<br>3. บันทึก Audit Log ลง stock_movements (movement_type = 'STOCK_OUT', change_qty = -quantity, ref_doc_id = เลขใบแจ้งหนี้)<br>4. หากเลือก pay_first สถานะจะเป็น 'รอชำระเงิน (ก่อนส่งของ)' หากเลือก ship_first สถานะจะเป็น 'รอจัดส่ง (เครดิตส่งของก่อน)' |
| ปุ่ม 'ออกใบเสร็จรับเงิน (RE)'<br>(สเต็ปที่ 3 หรือ 4) | POST /api/documents/{id}/advance<br>(เฉพาะ Sales, Admin) | อัปเดตเอกสารต้นทางใน documents<br>+ สร้างแถว RE ใหม่และคัดลอก document_items | • กรณีอ้างอิงจาก INV (รับเงินก่อนส่งของ): สร้าง RE ที่ workflow_step = 3, status = 'ชำระเงินแล้ว / รอคลังจัดส่ง'<br>• กรณีอ้างอิงจาก DO (ส่งของก่อนรับเงิน): สร้าง RE ที่ workflow_step = 4, status = 'เสร็จสิ้น' (ปิดการขายสมบูรณ์)<br>• เอกสารต้นทางถูกปรับสถานะใน DB เป็น 'ส่งต่อสเต็ปถัดไปแล้ว' เพื่อรักษา Foreign Key (ref_doc_id) โดยไม่ทำให้ยอดขายนับซ้ำ |
| ปุ่ม 'คลังอนุมัติใบส่งของ (DO)'<br>(สเต็ปที่ 3 หรือ 4) | POST /api/documents/{id}/advance<br>(เฉพาะ Warehouse, Admin) | อัปเดตเอกสารต้นทางใน documents<br>+ สร้างแถว DO ใหม่และคัดลอก document_items | • กรณีอ้างอิงจาก RE ที่จ่ายเงินแล้ว: สร้าง DO ที่ workflow_step = 4, status = 'เสร็จสิ้น'<br>• กรณีอ้างอิงจาก INV เครดิตส่งของก่อน: สร้าง DO ที่ workflow_step = 3, status = 'จัดส่งแล้ว / รอชำระเงิน' |
| ปุ่ม 'ยกเลิก (Void)' | POST /api/documents/{id}/void<br>(เฉพาะ Sales, Admin) | อัปเดต documents,<br>products, stock_movements | บังคับระบุสาเหตุ (void_reason) ห้ามว่าง และห้ามยกเลิกบิลที่ 'เสร็จสิ้น' แล้ว:<br>• หากบิลนั้นตัดสต็อกไปแล้ว (INV, DO, หรือ RE ที่ยังไม่จบงาน) ระบบจะบวกคืน products.stock_qty = stock_qty + quantity และสร้าง stock_movements (movement_type = 'VOID_RETURN', change_qty = +quantity)<br>• เปลี่ยนสถานะเอกสารเป็น 'ยกเลิก' และ is_stock_deducted = False |
| ปุ่มดูตัวอย่าง & พิมพ์ A4<br>(ไอคอนรูปดวงตา) | ประมวลผลบน Frontend<br>จากข้อมูล GET /api/documents<br>+ GET /api/customers | documents, document_items,<br>customers (address, phone) | • แบ่งหน้ากระดาษ A4 อัตโนมัติ หน้าละไม่เกิน 10 รายการสินค้า (totalPages = CEIL(items.length / 10))<br>• แปลงตัวเลขยอดสุทธิ grand_total เป็นคำอ่านภาษาไทยอัตโนมัติ (เช่น 'สองหมื่นสามร้อยสามสิบบาทถ้วน') |

---

## 4. หน้าข้อมูลลูกค้า (CustomersView.jsx)


| ส่วนการทำงาน / ปุ่มกด | เส้น API & สิทธิ์ RBAC | ตารางและคอลัมน์ใน DB | เงื่อนไขการตรวจสอบและผลกระทบต่อเอกสาร |
| --- | --- | --- | --- |
| ตารางรายชื่อลูกค้า<br>+ แท็บกรอง VAT + ค้นหา | GET /api/customers<br>(ผู้ใช้ที่ล็อกอินแล้ว) | ตาราง customers ทั้ง 9 คอลัมน์:<br>customer_id, company_name, customer_type, tax_id, vat_condition, contact_person, phone, address, credit_term_days | ดึงข้อมูลลูกค้าเรียงตาม customer_id กรองตามแท็บ vat_condition (ALL / vat_out / vat_in / no_vat) และค้นหาจากรหัส ชื่อบริษัท หรือเลขผู้เสียภาษี แบ่งหน้าละ 15 รายการ |
| ปุ่ม '+ เพิ่มลูกค้าใหม่' | POST /api/customers<br>(เฉพาะ Sales, Admin) | เขียนลงตาราง customers | 1. ตรวจเลขผู้เสียภาษี (tax_id) ต้องไม่เกิน 13 หลัก และตรวจห้ามซ้ำกับลูกค้ารายอื่นในตาราง customers<br>2. คำนวณรหัสลูกค้าใหม่อัตโนมัติ CUST-(MAX + 1) เช่น CUST-017 |
| ปุ่ม 'แก้ไข' ข้อมูลลูกค้า | PUT /api/customers/{id}<br>(เฉพาะ Sales, Admin) | อัปเดตตาราง customers<br>และอัปเดตเฉพาะ QT รออนุมัติในตาราง documents | เมื่อบันทึกการแก้ไขข้อมูลลูกค้า ระบบจะค้นหาในตาราง documents เฉพาะบิลของลูกค้ารายนี้ที่มี workflow_step == 1 และ status == 'รอการตัดสินใจ' เพื่อคำนวณภาษี (subtotal, vat_amount, grand_total) ใหม่ให้เป็นปัจจุบัน ส่วนบิลสเต็ป 2–4 ที่ออกไปแล้วจะไม่เปลี่ยนแปลงย้อนหลัง |

---

## 5. หน้าคลังสินค้า และประวัติเช็คสต็อก (WarehouseView.jsx)


| แท็บ / ปุ่มจัดการสต็อก | เส้น API & สิทธิ์ RBAC | ตารางและคอลัมน์ใน DB | สูตรการคำนวณสต็อกและการบันทึก Audit Trail |
| --- | --- | --- | --- |
| แท็บที่ 1:<br>รายการสต็อกสินค้า<br>& ตัวกรองสินค้าใกล้หมด | GET /api/products<br>(ทุก Role ดูได้;<br>Executive ซ่อนปุ่มแก้ไข) | ตาราง products:<br>sku_id, product_name, category, unit, unit_price, stock_qty, min_reorder_qty, damaged_qty, updated_at | คำนวณสถานะสินค้าแต่ละรายการจากสต็อกคงเหลือเทียบจุดสั่งซื้อขั้นต่ำ:<br>• stock_qty <= 0 ➔ 'หมดสต็อก'<br>• 0 < stock_qty <= min_reorder_qty ➔ 'ใกล้หมด'<br>• stock_qty > min_reorder_qty ➔ 'ปกติ' |
| ปุ่ม '+ สร้างรหัสสินค้าใหม่<br>(New SKU)' | POST /api/products<br>(เฉพาะ Warehouse, Admin) | เขียนลง products<br>และ stock_movements | รันรหัส SKU-E(ลำดับถัดไป) อัตโนมัติ ตั้ง damaged_qty = 0 และหากระบุสต็อกเริ่มต้น stock_qty > 0 ระบบจะสร้างประวัติ movement_type = 'STOCK_IN' (+stock_qty) ลงตาราง stock_movements ให้อัตโนมัติ |
| ปุ่ม '+ รับเข้า'<br>(ในแต่ละแถวสินค้า) | POST /api/products/{sku}/stock-in<br>(เฉพาะ Warehouse, Admin) | อัปเดต products.stock_qty<br>+ เพิ่มแถวใน stock_movements | • บังคับระบุจำนวนรับเข้า (> 0), ชื่อผู้ตรวจเช็คสต็อก (checker_name) และหมายเหตุแหล่งที่มา (note)<br>• คำนวณ: products.stock_qty = stock_qty + quantity<br>• บันทึก stock_movements: movement_type = 'STOCK_IN', change_qty = +quantity |
| ปุ่ม 'แก้ไขสต็อก'<br>(Stock Adjustment 3 โหมด) | POST /api/products/{sku}/adjust<br>(เฉพาะ Warehouse, Admin) | อัปเดต products.stock_qty<br>+ เพิ่มแถวใน stock_movements | บังคับระบุชื่อผู้เช็คสต็อกและสาเหตุการแก้ไข รองรับ 3 สูตรคำนวณ:<br>1. โหมดปรับลด (subtract): ตรวจ quantity <= stock_qty ➔ change_qty = -quantity, new_stock = stock_qty - quantity (บันทึก ADJUST_SUBTRACT)<br>2. โหมดปรับเพิ่ม (add): change_qty = +quantity, new_stock = stock_qty + quantity (บันทึก ADJUST_ADD)<br>3. โหมดตั้งยอดคงเหลือใหม่ (exact): change_qty = exact_qty - stock_qty, new_stock = exact_qty (หากผลต่าง > 0 เป็น ADJUST_ADD หาก < 0 เป็น ADJUST_SUBTRACT) |
| ปุ่ม 'เคลม'<br>(สินค้าตีกลับ 2 รูปแบบ) | POST /api/products/{sku}/claim<br>(เฉพาะ Warehouse, Admin) | อัปเดต products (stock_qty, damaged_qty)<br>+ เพิ่มแถวใน stock_movements | บังคับระบุเหตุผลการเคลมและผู้ตรวจเช็ค แบ่งเป็น 2 กรณี:<br>1. คืนสต็อกพร้อมขาย (restock): สินค้าสภาพสมบูรณ์ ➔ stock_qty = stock_qty + quantity, บันทึก movement_type = 'CLAIM_RESTOCK' (+quantity)<br>2. ตัดสต็อกของเสียชำรุด (damaged): ตรวจ quantity <= stock_qty ➔ หักของดีออก stock_qty = stock_qty - quantity และบวกยอดของเสียสะสม damaged_qty = damaged_qty + quantity พร้อมบันทึก movement_type = 'CLAIM_DAMAGED' (-quantity) |
| แท็บที่ 2:<br>ประวัติเช็คสต็อก &<br>ความเคลื่อนไหว | GET /api/stock-movements | ตาราง stock_movements<br>JOIN products (product_name) | เรียงตามเวลาทำรายการล่าสุด (created_at DESC, log_id DESC) แปลงรหัส movement_type ทั้ง 7 ประเภทเป็นป้ายภาษาไทย แสดงจำนวน +/- เหตุผล เอกสารอ้างอิง และชื่อผู้ตรวจเช็คสต็อก |

---

## 6. หน้าศูนย์ออกรายงานธุรกิจ 6 หมวด (ReportsView.jsx)

ดึงชุดข้อมูลผ่าน GET /api/reports (จำกัดสิทธิ์เฉพาะ Executive และ Admin) และผูกปุ่ม 'Export Excel' เข้ากับเส้น GET /api/reports/export ซึ่งฝั่ง Backend (ไฟล์ Backend/reports_service.py) จะสร้างไฟล์ .csv พร้อมเติมรหัส UTF-8 BOM (\ufeff) เพื่อให้เปิดในโปรแกรม Microsoft Excel แล้วภาษาไทยไม่เพี้ยน


| หมวดรายงาน (6 แท็บ) | ตารางต้นทางที่ดึงมา | การ์ดสรุปผลด้านบนตาราง | วิธีคัดกรองและสูตรการคำนวณในตาราง |
| --- | --- | --- | --- |
| รายงานที่ 1:<br>เปรียบเทียบยอดขาย<br>(yoy_compare) | ตาราง documents<br>(บิลที่ชำระเงินแล้วตาม issue_date)<br>+ monthly_targets.json | 1. รวมฐานที่ใช้เทียบ<br>2. รวมยอดขายจริงปีที่เลือก<br>3. สรุปผลต่างรวม (บาท และ %) | • เลือกปีหลัก (2024–2026) เทียบกับ 3 เกณฑ์: ข้ามปี (เลือกปีเทียบได้อิสระ), เดือนก่อนหน้า, หรือเป้าหมายรายเดือน<br>• ผลต่างแต่ละเดือน = ยอดปีหลัก - ค่าฐานที่ใช้เทียบ<br>• % เปลี่ยนแปลง = ((ยอดปีหลัก - ค่าฐานที่ใช้เทียบ) / ค่าฐานที่ใช้เทียบ) × 100 |
| รายงานที่ 2:<br>ยอดขายและภาษี (VAT)<br>(sales_vat) | ตาราง documents<br>JOIN customers<br>(company_name, tax_id) | 1. รวมมูลค่าก่อนภาษี<br>2. รวมภาษีขาย (VAT 7%)<br>3. รวมยอดขายสุทธิทั้งสิ้น | • คัดกรองเฉพาะบิลขายจริง: status != 'ยกเลิก', status != 'ส่งต่อสเต็ปถัดไปแล้ว' และ doc_type_code != 'QT' (ไม่นำใบเสนอราคามารวมเป็นภาษีขาย)<br>• กรองแยกตามประเภทภาษี (vat_out, vat_in, no_vat) และเดือน/วันที่ของ issue_date<br>• รวมยอด: SUM(subtotal), SUM(vat_amount), SUM(grand_total) |
| รายงานที่ 3:<br>ความเคลื่อนไหวสต็อก<br>(stock_movement) | ตาราง stock_movements<br>JOIN products | 1. รวมยอดรับเข้า / ดึงคืน (+หน่วย)<br>2. รวมยอดตัดขาย / ของเสีย (-หน่วย) | • กรองตามเดือน/วันที่ของ created_at และประเภทรายการ (รับเข้าคลัง, ตัดสต็อกขาย, ดึงคืน Void)<br>• รวมยอดรับเข้า = SUM(change_qty) เฉพาะแถวที่ change_qty > 0<br>• รวมยอดจ่ายออก = SUM(ABS(change_qty)) เฉพาะแถวที่ change_qty < 0 |
| รายงานที่ 4:<br>สต็อก & สั่งซื้อเพิ่ม<br>(inventory_reorder) | ตาราง products<br>(stock_qty, min_reorder_qty,<br>unit_price, updated_at) | 1. รวมมูลค่าสินค้าคงคลัง<br>2. จำนวนรายการต่ำกว่าเกณฑ์ | • มูลค่าคงคลังแต่ละรายการ (คำนวณตามราคาขายต่อหน่วย):<br>  totalValue = stock_qty × unit_price<br>• สูตรคำนวณจำนวนแนะนำให้สั่งซื้อเพิ่มอัตโนมัติ:<br>  ถ้า stock_qty <= min_reorder_qty ➔ recommendedOrder = MAX((min_reorder_qty × 2) - stock_qty, 10)<br>  ถ้าสต็อกปกติ ➔ recommendedOrder = 0 |
| รายงานที่ 5:<br>ยอดซื้อลูกค้า & ค้างชำระ<br>(customer_billing) | ตาราง customers<br>LEFT JOIN documents<br>(ที่ status != 'ยกเลิก') | 1. รวมยอดรอชำระเงินทั้งหมด<br>2. รวมยอดรับชำระเสร็จสิ้นแล้ว | คำนวณแยกตามรายลูกค้า (กรองตามเดือน/วันที่ของบิลได้):<br>• ยอดรอชำระเงิน (สเต็ป 2–3) = SUM(grand_total) ของบิลสถานะรอชำระเงิน/รอจัดส่ง/จัดส่งแล้วรอชำระเงิน<br>• ยอดชำระเสร็จสิ้น (สเต็ป 4) = SUM(grand_total) ของบิลสถานะ 'เสร็จสิ้น' หรือ 'ชำระเงินแล้ว / รอคลังจัดส่ง'<br>• ยอดซื้อสะสมรวม = ยอดรอชำระเงิน + ยอดชำระเสร็จสิ้น |
| รายงานที่ 6:<br>ประวัติยกเลิกบิล (Void)<br>(void_audit) | ตาราง documents (status='ยกเลิก')<br>+ stock_movements (VOID_RETURN)<br>+ products (damaged_qty) | 1. รวมบิลที่ถูกยกเลิก (จำนวน & มูลค่า)<br>2. รวมสินค้าชำรุด/เคลมสะสมในคลัง | • ดึงเอกสารที่ status == 'ยกเลิก' แสดงสาเหตุ void_reason และมูลค่าบิล SUM(grand_total)<br>• จำนวนสต็อกที่ดึงคืนคำนวณจาก SUM(ABS(change_qty)) ของตาราง stock_movements ที่มี movement_type = 'VOID_RETURN' และผูกกับ ref_doc_id นั้น (หากยกเลิกใบเสนอราคา QT จะแสดง +0 หน่วยตามจริง)<br>• สินค้าชำรุดสะสมรวม = SUM(products.damaged_qty) จากสินค้าทุกตัวในคลัง |

---

## 7. หน้าจัดการผู้ใช้งานระบบ (AdminView.jsx)

จำกัดสิทธิ์การเข้าถึงทั้งหน้าเว็บและระดับ API เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น โดยทุกการเปลี่ยนแปลงในตาราง users จะมีผลกับปุ่มเข้าสู่ระบบทันที


| ส่วนการทำงาน / ปุ่มกด | เส้น API & สิทธิ์ RBAC | ตารางและคอลัมน์ใน DB | ตรรกะการทำงานและระบบป้องกันความผิดพลาด |
| --- | --- | --- | --- |
| ตารางรายชื่อผู้ใช้งาน<br>& ตัวกรองตำแหน่ง (Role) | GET /api/users<br>(เฉพาะ Admin) | ตาราง users:<br>user_id, full_name, email, role, status | ดึงบัญชีทั้งหมดเรียงตาม user_id โดยฟังก์ชัน serialize_user จะตัดคอลัมน์ password_hash ออกเสมอเพื่อความปลอดภัย และแสดงป้ายกำกับ 'คุณ' บนแถวบัญชีที่กำลังล็อกอินอยู่ |
| ปุ่ม '+ เพิ่มผู้ใช้งาน'<br>(ตั้งอีเมล รหัสผ่าน และ Role) | POST /api/users<br>(เฉพาะ Admin) | เขียนลงตาราง users | ตรวจอีเมลห้ามซ้ำ ตรวจความยาวรหัสผ่าน >= 4 ตัวอักษร รันรหัส U-(MAX + 1) เช่น U-006 เข้ารหัสรหัสผ่านด้วย PBKDF2-HMAC-SHA256 เก็บลง password_hash และตั้ง status = 'ACTIVE' (สามารถนำไปกด Login ได้ทันที) |
| ปุ่ม 'แก้ไข'<br>(ชื่อ อีเมล Role รหัสผ่านใหม่) | PUT /api/users/{user_id}<br>(เฉพาะ Admin) | อัปเดตตาราง users | • หากช่องรหัสผ่านใหม่เว้นว่างไว้ ระบบจะคงค่า password_hash เดิมไว้ แต่หากกรอกรหัสใหม่จะคำนวณ Hash ใหม่ทันที<br>• ระบบ Safety Lock: ป้องกันไม่ให้ Admin เปลี่ยน Role ของบัญชีตนเองที่กำลังล็อกอินอยู่ไปเป็นตำแหน่งอื่น |
| ปุ่ม 'ระงับ' / 'เปิดใช้'<br>(สลับสถานะบัญชี) | PATCH /api/users/{id}/toggle-status<br>(เฉพาะ Admin) | อัปเดตคอลัมน์ users.status | • สลับค่าระหว่าง 'ACTIVE' (ใช้งานปกติ) กับ 'SUSPENDED' (ระงับการใช้งาน)<br>• ระบบ Safety Lock: ปิดปุ่มและบล็อกในระดับ API ไม่ให้ Admin เผลอกดระงับบัญชีของตนเอง<br>• ทันทีที่เปลี่ยนเป็น 'SUSPENDED' ผู้ใช้นั้นจะไม่สามารถ Login หรือเรียก API ใดๆ ได้อีก |

