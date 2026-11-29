# เอกสารข้อมูลระบบฉบับสมบูรณ์สำหรับจัดทำรูปเล่มและแผนภาพ (System Specification & Diagrams Export)
**ชื่อโครงการ:** Mangkang Flow (ระบบจัดการสต็อกและเอกสารธุรกิจเครื่องเขียนครบวงจร)  
**กรณีศึกษา / ลูกค้า:** หจก. เจริญทรัพย์ มั่งคั่ง (Charoensap Mangkang) จ.ภูเก็ต  
**ผู้จัดทำโครงการ:** นายสรายุทธ สิ่งประสงค์  
**สถาปัตยกรรมและเทคโนโลยี:** React 18, Vite, Tailwind CSS, Recharts, PostgreSQL (Relational Database)

---

## คำแนะนำสำหรับนำไปใช้ใน Gemini on Web (Prompt สำเร็จรูป)
> **วิธีใช้งาน:** สามารถอัปโหลดไฟล์ `.md` นี้เข้าสู่ **Gemini on Web** หรือคัดลอกเนื้อหาทั้งหมดไปวาง แล้วพิมพ์คำสั่งต่อท้าย เช่น:
> - *"จากไฟล์ข้อมูลระบบ Mangkang Flow นี้ ช่วยเขียนบทที่ 3 การวิเคราะห์และออกแบบระบบ (System Analysis and Design) อธิบาย Use Case Diagram, Use Case Description, Sequence Diagram และ ER Diagram พร้อมตาราง Data Dictionary ให้เป็นภาษาวิชาการสำหรับส่งอาจารย์วิชากระบวนการซอฟต์แวร์"*
> - หรือนำโค้ดบล็อก `plantuml` ไปวางที่เว็บ [PlantText](https://www.planttext.com/) / นำโค้ดบล็อก `mermaid` ไปวางที่ [Mermaid Live Editor](https://mermaid.live/) เพื่อ Export รูปภาพความละเอียดสูง (`.png` / `.svg`) เข้าเล่มรายงานได้ทันที

---

## ส่วนที่ 1: สรุปกฎทางธุรกิจและขอบเขตระบบล่าสุด (Updated Business Rules)

ระบบได้รับการปรับปรุงให้สอดคล้องกับการปฏิบัติงานจริงของบริษัทจำหน่ายอุปกรณ์เครื่องเขียน ดังนี้:

### 1.1 สิทธิ์ผู้ใช้งาน 4 บทบาท (RBAC - Role-Based Access Control)
1. **ผู้ดูแลระบบ / เจ้าของ (`Admin`):**
   - สืบทอดสิทธิ์ทั้งหมดของทุกแผนก (Super User / Generalization)
   - จัดการบัญชีผู้ใช้งาน (`เพิ่ม`, `แก้ไขสิทธิ์`, `ระงับ/เปิดใช้งาน`)
2. **ผู้บริหาร (`Executive`):**
   - เข้าถึงเมนูหลักเฉพาะ **`แดชบอร์ด`** และ **`รายงาน`**
   - ดู KPI ยอดขายสะสมรายปี (เลือกปี `2026`, `2025`, `2024`), ยอดรอรับชำระเงินบิลค้างจ่าย (เลือกดู `รวมทั้งหมด` หรือแยก `รายเดือน`), และเปรียบเทียบยอดขายย้อนหลัง 3 ปี (`ปีก่อนหน้า`, `ปีถัดไป`, `เดือนก่อนหน้า`, `เป้าหมาย`, `กำหนดเอง`)
   - สามารถคลิกจากการ์ดบนแดชบอร์ดเข้าไปดูรายการเอกสารการขายและสต็อกสินค้าใกล้หมดในโหมด **ดูอย่างเดียว (`Read-Only`)** โดยไม่สามารถกดสร้าง แก้ไข หรือยกเลิกรายการได้
3. **ฝ่ายขาย (`Sales`):**
   - เข้าถึงเมนู **`จัดการเอกสารธุรกิจ`** และ **`ข้อมูลลูกค้า`**
   - เพิ่ม/แก้ไขข้อมูลลูกค้า และกำหนดเงื่อนไขภาษีประจำตัวลูกค้า 3 รูปแบบ (`VAT นอก 7%`, `VAT ใน 7%`, `ไม่มี VAT`)
   - สร้าง **`ใบเสนอราคา (QT)`**, **`ใบแจ้งหนี้ (INV)`**, **`ใบเสร็จรับเงิน (RE)`** และมีสิทธิ์กด **`ยกเลิกเอกสาร (Void)`** พร้อมระบุสาเหตุเพื่อดึงสต็อกคืนคลังอัตโนมัติ (ไม่สามารถกดอนุมัติใบส่งของแทนฝ่ายคลังได้)
4. **ฝ่ายคลังสินค้า (`Warehouse`):**
   - เข้าถึงเมนู **`คลังสินค้า`** และ **`จัดการเอกสารธุรกิจ`**
   - สร้างรหัสสินค้าใหม่ (`SKU`), รับสินค้าเข้าคลัง (`+ รับเข้า`), แก้ไขยอดสต็อกจากการตรวจนับจริงหรือคีย์ผิด (`Stock Adjustment`: ปรับเพิ่ม/ปรับลด/ตั้งยอดใหม่), และจัดการเคลมสินค้า (`Claim`: คืนสต็อกพร้อมขาย / ตัดเป็นของเสียชำรุด) โดยทุกรายการ **บังคับระบุเหตุผลและชื่อผู้ตรวจเช็คสต็อก**
   - ในหน้าเอกสารธุรกิจ มีสิทธิ์กดอนุมัติและออก **`ใบส่งของ (DO)`** เท่านั้น

### 1.2 กฎการคำนวณภาษีมูลค่าเพิ่ม 3 รูปแบบ & การล็อกค่าตามประวัติเอกสาร (VAT Snapshot)
- ผูกเงื่อนไขภาษีไว้ที่ข้อมูลลูกค้า (`customers.vat_condition`) แบ่งเป็น:
  1. **`vat_out` (VAT นอก 7%):** $\text{Subtotal} = \text{รวมราคาสินค้า}$, $\text{VAT} = \text{Subtotal} \times 0.07$, $\text{Grand Total} = \text{Subtotal} + \text{VAT}$
  2. **`vat_in` (VAT ใน 7%):** $\text{Grand Total} = \text{รวมราคาสินค้า}$, $\text{Subtotal} = \text{Grand Total} / 1.07$, $\text{VAT} = \text{Grand Total} - \text{Subtotal}$
  3. **`no_vat` (ไม่มี VAT 0%):** $\text{Subtotal} = \text{Grand Total}$, $\text{VAT} = 0$
- **กฎ Historical VAT Snapshot:** เมื่อแก้ไขรูปแบบภาษีของลูกค้าในหน้าข้อมูลลูกค้า ระบบจะอัปเดตเฉพาะ **เอกสารใหม่** และ **ใบเสนอราคา (`QT`) ที่ยังรอการตัดสินใจ** เท่านั้น ส่วนเอกสารที่ยืนยันไปแล้ว (`INV`, `DO`, `RE`) จะเก็บค่า `vat_condition` เดิมไว้ในตาราง `documents` ไม่เปลี่ยนแปลงย้อนหลัง

### 1.3 ลำดับเอกสารการขาย 4 ขั้นตอน & เงื่อนไขการส่งของ/รับเงิน 2 รูปแบบ
- **ขั้นที่ 1: `ใบเสนอราคา (QT)`** *(ฝ่ายขาย)* ➔ สถานะ `รอการตัดสินใจ` (**ยังไม่ตัดสต็อก**)
- **ขั้นที่ 2: `ใบแจ้งหนี้ (INV)`** *(ฝ่ายขาย)* ➔ **ตรวจสอบของคงเหลือและตัดสต็อกสินค้าทันที!** พร้อมเลือกเงื่อนไขการค้า (`flow_condition`) ได้ 2 กรณี:
  - **กรณีที่ 1 `pay_first` (มาตรฐาน - รับเงินก่อนส่งของ):**
    1. ออก `ใบแจ้งหนี้ (INV)` ➔ สถานะ `รอชำระเงิน (ก่อนส่งของ)` (ตัดสต็อกแล้ว)
    2. ฝ่ายขายรับเงินและออก **`ใบเสร็จรับเงิน (RE)`** (อ้างอิง `INV`) ➔ สถานะ `ชำระเงินแล้ว / รอคลังจัดส่ง`
    3. ฝ่ายคลังสินค้าตรวจสอบและอนุมัติออก **`ใบส่งของ (DO)`** (อ้างอิง `RE`) ➔ สถานะ `เสร็จสิ้น`
  - **กรณีที่ 2 `ship_first` (ลูกค้าเครดิต/หน่วยงานราชการ - ส่งของก่อนรับเงิน):**
    1. ออก `ใบแจ้งหนี้ (INV)` ➔ สถานะ `รอจัดส่ง (เครดิตส่งของก่อน)` (ตัดสต็อกแล้ว)
    2. ฝ่ายคลังสินค้าอนุมัติจัดส่งและออก **`ใบส่งของ (DO)`** ก่อน (อ้างอิง `INV`) ➔ สถานะ `จัดส่งแล้ว / รอชำระเงิน`
    3. เมื่อครบเทอมเครดิต ฝ่ายขายรับชำระเงินและออก **`ใบเสร็จรับเงิน (RE)`** (อ้างอิง `DO`) ➔ สถานะ `เสร็จสิ้น`
- **การยกเลิกเอกสาร (`Void`):** หากฝ่ายขายกดยกเลิกเอกสารที่ตัดสต็อกไว้แล้วและยังไม่ปิดการขาย (`INV`, `DO`, หรือ `RE` ที่รอจัดส่ง) ระบบจะบังคับกรอกสาเหตุการยกเลิก และ **บวกจำนวนสต็อกคืนเข้าคลังอัตโนมัติ** พร้อมลงบันทึกใน `stock_movements`

---

## ส่วนที่ 2: แผนภาพยูสเคส (Use Case Diagram)

### 2.1 โค้ด PlantUML สำหรับ Use Case Diagram
```plantuml
@startuml
left to right direction
skinparam packageStyle rectangle
skinparam shadowing false

actor "ผู้ดูแลระบบ / เจ้าของ\n(Admin)" as Admin
actor "ผู้บริหาร\n(Executive)" as Executive
actor "ฝ่ายขาย\n(Sales)" as Sales
actor "ฝ่ายคลังสินค้า\n(Warehouse)" as Warehouse

' Admin สืบทอดสิทธิ์จากทุกบทบาท
Admin --|> Executive
Admin --|> Sales
Admin --|> Warehouse

rectangle "ระบบ Mangkang Flow (จัดการสต็อกและเอกสารธุรกิจเครื่องเขียน)" {
  usecase "เข้าสู่ระบบและตรวจสอบสิทธิ์ (RBAC)" as UC01
  usecase "จัดการบัญชีผู้ใช้งานและสิทธิ์ระบบ" as UC02

  ' กลุ่มงานฝ่ายขายและลูกค้า
  usecase "จัดการข้อมูลลูกค้าและกำหนดรูปแบบ VAT\n(VAT นอก / VAT ใน / ไม่มี VAT)" as UC03
  usecase "สร้างใบเสนอราคา (QT)\n[ยังไม่ตัดสต็อก]" as UC04
  usecase "สร้างใบแจ้งหนี้ (INV) และเลือกเงื่อนไข\n[รับเงินก่อนส่งของ / ส่งของก่อนรับเงิน]" as UC05
  usecase "ตัดสต็อกสินค้าอัตโนมัติ" as UC05_Sub
  usecase "สร้างใบเสร็จรับเงิน (RE)\n[อ้างอิงใบแจ้งหนี้ หรือ ใบส่งของ]" as UC06
  usecase "ยกเลิกเอกสารการขาย (Void)\nพร้อมระบุสาเหตุ" as UC07
  usecase "คืนยอดสต็อกเข้าคลังอัตโนมัติ" as UC07_Sub
  usecase "ดูตัวอย่างและพิมพ์เอกสารมาตรฐาน A4" as UC08

  ' กลุ่มงานคลังสินค้า
  usecase "อนุมัติจัดส่งและออกใบส่งของ (DO)\n[อ้างอิงใบเสร็จ หรือ ใบแจ้งหนี้เครดิต]" as UC09
  usecase "จัดการรหัสสินค้า (SKU) และจุดสั่งซื้อขั้นต่ำ" as UC10
  usecase "รับสินค้าเข้าคลัง (+Stock In)\nพร้อมระบุผู้ตรวจเช็ค" as UC11
  usecase "แก้ไขปรับปรุงยอดสต็อก (Stock Adjustment)\nพร้อมเหตุผลและผู้เช็คสต็อก" as UC12
  usecase "บันทึกเคลม/สินค้าตีกลับ\n(คืนสต็อกดี / ตัดของเสีย) พร้อมเหตุผล" as UC13

  ' กลุ่มงานผู้บริหารและรายงาน
  usecase "ดูแดชบอร์ดผู้บริหาร\n(ยอดขายรายปี / ยอดรอรับชำระรายเดือน / เปรียบเทียบ 3 ปี)" as UC14
  usecase "ดูรายการเอกสารและคลังสินค้า\nแบบอ่านอย่างเดียว (Read-Only)" as UC15
  usecase "ดูและส่งออกรายงานธุรกิจ 6 หมวดหมู่เป็น Excel (.csv)" as UC16
}

' ความสัมพันธ์ของผู้ดูแลระบบ
Admin --> UC02

' ความสัมพันธ์ของผู้บริหาร
Executive --> UC01
Executive --> UC14
Executive --> UC15
Executive --> UC16

' ความสัมพันธ์ของฝ่ายขาย
Sales --> UC01
Sales --> UC03
Sales --> UC04
Sales --> UC05
Sales --> UC06
Sales --> UC07
Sales --> UC08

' ความสัมพันธ์ของฝ่ายคลังสินค้า
Warehouse --> UC01
Warehouse --> UC09
Warehouse --> UC08
Warehouse --> UC10
Warehouse --> UC11
Warehouse --> UC12
Warehouse --> UC13

' Include Relationships
UC05 ..> UC05_Sub : <<include>>
UC07 ..> UC07_Sub : <<extend>>\n(กรณีเอกสารตัดสต็อกแล้ว)
@enduml
```

### 2.2 โค้ด Mermaid สำหรับพรีวิว Use Case Structure
```mermaid
flowchart LR
    Admin["ผู้ดูแลระบบ (Admin)"]
    Exec["ผู้บริหาร (Executive)"]
    Sales["ฝ่ายขาย (Sales)"]
    WH["ฝ่ายคลังสินค้า (Warehouse)"]

    subgraph System["Mangkang Flow System"]
        UC02["UC02: จัดการผู้ใช้งานระบบ"]
        UC03["UC03: จัดการลูกค้า & เงื่อนไข VAT 3 แบบ"]
        UC04["UC04: สร้างใบเสนอราคา (QT)"]
        UC05["UC05: สร้างใบแจ้งหนี้ (INV) + ตัดสต็อกทันที"]
        UC06["UC06: ออกใบเสร็จรับเงิน (RE)"]
        UC07["UC07: ยกเลิกเอกสาร (Void) + คืนสต็อก"]
        UC08["UC08: พิมพ์เอกสาร A4"]
        UC09["UC09: คลังอนุมัติออกใบส่งของ (DO)"]
        UC10["UC10: จัดการรหัสสินค้า (SKU)"]
        UC11["UC11: รับสินค้าเข้าคลัง (+Stock In)"]
        UC12["UC12: แก้ไขยอดสต็อก (Adjustment + เหตุผล)"]
        UC13["UC13: บันทึกเคลม (คืนสต็อก/ตัดของเสีย + เหตุผล)"]
        UC14["UC14: ดูแดชบอร์ดเปรียบเทียบ 3 ปี & ยอดค้างชำระรายเดือน"]
        UC15["UC15: ดูเอกสาร/สต็อกโหมด Read-Only"]
        UC16["UC16: ออกรายงาน 6 หมวดหมู่ & Export Excel"]
    end

    Admin --> UC02
    Admin -. "สืบทอดสิทธิ์ทุกแผนก" .-> Exec
    Admin -.-> Sales
    Admin -.-> WH

    Exec --> UC14
    Exec --> UC15
    Exec --> UC16

    Sales --> UC03
    Sales --> UC04
    Sales --> UC05
    Sales --> UC06
    Sales --> UC07
    Sales --> UC08

    WH --> UC09
    WH --> UC08
    WH --> UC10
    WH --> UC11
    WH --> UC12
    WH --> UC13
```

### 2.3 ตารางอธิบายรายละเอียด Use Case หลัก (Use Case Summary Table)
| รหัส | ชื่อ Use Case | ผู้เกี่ยวข้อง (Actor) | คำอธิบายการทำงานหลัก |
| :--- | :--- | :--- | :--- |
| **UC02** | จัดการบัญชีผู้ใช้งานระบบ | `Admin` | เพิ่ม แก้ไข กำหนด Role (`Admin`, `Executive`, `Sales`, `Warehouse`) และระงับสิทธิ์พนักงาน |
| **UC03** | จัดการข้อมูลลูกค้าและ VAT | `Sales`, `Admin` | บันทึกลูกค้าและกำหนด `vat_out` (นอก 7%), `vat_in` (ใน 7%), หรือ `no_vat` (ไม่มีภาษี) โดยเอกสารเก่าที่ยืนยันแล้วจะไม่เปลี่ยนตาม |
| **UC04** | สร้างใบเสนอราคา (`QT`) | `Sales`, `Admin` | ออกเอกสารเสนอราคาให้ลูกค้า สถานะ `รอการตัดสินใจ` ยังไม่หักสต็อก |
| **UC05** | สร้างใบแจ้งหนี้ (`INV`) | `Sales`, `Admin` | ยืนยันคำสั่งซื้อ ตรวจสอบของคงเหลือ **ตัดสต็อกทันที** และเลือกเงื่อนไข `รับเงินก่อนส่งของ` หรือ `ส่งของก่อนรับเงิน (เครดิต)` |
| **UC06** | สร้างใบเสร็จรับเงิน (`RE`) | `Sales`, `Admin` | อ้างอิงจาก `INV` (กรณีรับเงินก่อนส่งของ) หรืออ้างอิงจาก `DO` (กรณีส่งของก่อนรับเงิน) เพื่อยืนยันการรับชำระเงิน |
| **UC07** | ยกเลิกเอกสาร (`Void`) | `Sales`, `Admin` | บันทึกสาเหตุการยกเลิก เปลี่ยนสถานะเป็น `ยกเลิก` และบวกสต็อกคืนเข้าคลังอัตโนมัติหากบิลนั้นตัดสต็อกไปแล้ว |
| **UC09** | อนุมัติออกใบส่งของ (`DO`) | `Warehouse`, `Admin` | ฝ่ายคลังตรวจสอบและอนุมัติจัดส่งสินค้า โดยอ้างอิงจาก `RE` (ที่จ่ายเงินแล้ว) หรือ `INV` (ที่เป็นเงื่อนไขเครดิตส่งของก่อน) |
| **UC11** | รับสินค้าเข้าคลัง (`Stock In`) | `Warehouse`, `Admin` | เพิ่มยอดสต็อกสินค้าตามล็อตที่รับเข้า พร้อมบันทึกชื่อผู้ตรวจเช็คและหมายเหตุ |
| **UC12** | แก้ไขยอดสต็อก (`Adjustment`) | `Warehouse`, `Admin` | ปรับเพิ่ม/ปรับลด/ตั้งยอดใหม่กรณีคีย์ผิดหรือตรวจนับสต็อกจริงไม่ตรง บังคับระบุเหตุผลและชื่อผู้ตรวจเช็คลง Audit Log |
| **UC13** | บันทึกเคลม/สินค้าตีกลับ | `Warehouse`, `Admin` | เลือกคืนเข้าสต็อกพร้อมขาย (`+`) หรือตัดเป็นของเสียสะสม (`-`) พร้อมระบุเหตุผลและชื่อผู้เช็ค |
| **UC14** | ดูแดชบอร์ดผู้บริหาร | `Executive`, `Admin` | ดูยอดขายสะสมเลือกปีได้, ยอดรอรับชำระเงินเลือกกรองรายเดือนหรือรวมทั้งหมดได้, และกราฟเปรียบเทียบยอดขายย้อนหลัง 3 ปี |
| **UC16** | ออกรายงานและ Export Excel | `Executive`, `Admin` | ดูรายงานธุรกิจ 6 หมวดหมู่ กรองตามเดือน/วันที่ และดาวน์โหลดเป็นไฟล์ `.csv` (UTF-8 BOM) สำหรับเปิดใน Excel |

---

## ส่วนที่ 3: แผนภาพลำดับการทำงาน (Sequence Diagrams)

### 3.1 Sequence Diagram ที่ 1: กระบวนการออกเอกสารการขาย 4 ขั้นตอน, การตัดสต็อก และ 2 เงื่อนไขการส่งของ/รับเงิน
อธิบายการทำงานร่วมกันระหว่าง **ฝ่ายขาย (`Sales`)** และ **ฝ่ายคลังสินค้า (`Warehouse`)** ตั้งแต่ใบเสนอราคา จนจบกระบวนการทั้งแบบ `รับเงินก่อนส่งของ` และ `เครดิตส่งของก่อนรับเงิน`

#### โค้ด PlantUML (SD-01)
```plantuml
@startuml
skinparam maxMessageSize 180
skinparam shadowing false

actor "ฝ่ายขาย\n(Sales)" as Sales
actor "ฝ่ายคลังสินค้า\n(Warehouse)" as WH
participant "SalesView (UI)" as UI
participant "DocumentController\n(App Logic)" as Logic
database "PostgreSQL Database\n(customers, products,\ndocuments, stock_movements)" as DB

== ขั้นที่ 1: ออกใบเสนอราคา (QT) [ยังไม่ตัดสต็อก] ==
Sales -> UI : 1. เลือกลูกค้าและรายการสินค้า สร้างใบเสนอราคา (QT)
UI -> Logic : 2. ดึงเงื่อนไขภาษีลูกค้า (vat_out / vat_in / no_vat) และคำนวณยอด
Logic -> DB : 3. INSERT documents (type='QT', status='รอการตัดสินใจ', is_stock_deducted=false)
DB --> UI : 4. บันทึก QT สำเร็จ (ยังไม่หักสต็อก)

== ขั้นที่ 2: ยืนยันใบแจ้งหนี้ (INV) [จุดตัดสต็อกทันที + เลือกเงื่อนไขการค้า] ==
Sales -> UI : 5. กดออกใบแจ้งหนี้ (อ้างอิง QT หรือสร้างใหม่)\nพร้อมเลือก flowCondition (pay_first หรือ ship_first)
UI -> Logic : 6. ส่งคำสั่งสร้างใบแจ้งหนี้ (INV)
Logic -> DB : 7. SELECT stock_qty FROM products (ตรวจสอบสต็อกคงเหลือ)
DB --> Logic : 8. ส่งคืนยอดสต็อกปัจจุบัน

alt สต็อกไม่เพียงพอ [stock_qty < quantity]
    Logic --> UI : 9a. แจ้งเตือนข้อผิดพลาด "สต็อกสินค้าไม่เพียงพอ"
    UI --> Sales : 10a. แสดงข้อความแจ้งเตือนและระงับการออกใบแจ้งหนี้
else สต็อกเพียงพอ [stock_qty >= quantity]
    Logic -> DB : 9b. UPDATE products SET stock_qty = stock_qty - quantity
    Logic -> DB : 10b. INSERT stock_movements (type='STOCK_OUT', ref=INV_ID)
    Logic -> DB : 11b. INSERT documents (type='INV', Snapshot vat_condition, flow_condition)
    DB --> UI : 12b. ยืนยันสร้าง INV และตัดสต็อกสำเร็จ

    == ขั้นที่ 3 และ 4: แยกตามเงื่อนไขการส่งของและรับชำระเงิน ==
    alt กรณีที่ 1: รับเงินก่อนส่งของ [flow_condition == 'pay_first']
        Sales -> UI : 13a. ลูกค้าชำระเงิน -> ฝ่ายขายกดออก "ใบเสร็จรับเงิน (RE)" อ้างอิง INV
        UI -> Logic : 14a. อัปเดตสเต็ปเป็น RE (status='ชำระเงินแล้ว / รอคลังจัดส่ง')
        Logic -> DB : 15a. INSERT documents (type='RE', ref_doc_id=INV_ID)
        WH -> UI : 16a. ฝ่ายคลังตรวจสอบใบเสร็จ -> กดอนุมัติออก "ใบส่งของ (DO)" อ้างอิง RE
        UI -> Logic : 17a. อัปเดตสเต็ปเป็น DO (status='เสร็จสิ้น' - ไม่ตัดสต็อกซ้ำ)
        Logic -> DB : 18a. INSERT documents (type='DO', ref_doc_id=RE_ID, status='เสร็จสิ้น')
    else กรณีที่ 2: ส่งของก่อนรับเงิน / ลูกค้าเครดิต [flow_condition == 'ship_first']
        WH -> UI : 13b. ฝ่ายคลังกดอนุมัติออก "ใบส่งของ (DO)" อ้างอิง INV เพื่อจัดส่งก่อน
        UI -> Logic : 14b. อัปเดตสเต็ปเป็น DO (status='จัดส่งแล้ว / รอชำระเงิน' - ไม่ตัดสต็อกซ้ำ)
        Logic -> DB : 15b. INSERT documents (type='DO', ref_doc_id=INV_ID)
        Sales -> UI : 16b. ลูกค้าชำระเงินตามเครดิต -> ฝ่ายขายกดออก "ใบเสร็จรับเงิน (RE)" อ้างอิง DO
        UI -> Logic : 17b. อัปเดตสเต็ปเป็น RE (status='เสร็จสิ้น')
        Logic -> DB : 18b. INSERT documents (type='RE', ref_doc_id=DO_ID, status='เสร็จสิ้น')
    end
end
@enduml
```

#### โค้ด Mermaid (SD-01)
```mermaid
sequenceDiagram
    actor Sales as ฝ่ายขาย (Sales)
    actor WH as ฝ่ายคลัง (Warehouse)
    participant UI as SalesView (UI)
    participant Logic as DocumentController
    participant DB as Database (PostgreSQL)

    Sales->>UI: 1. สร้างใบเสนอราคา (QT)
    UI->>Logic: 2. ดึง VAT ลูกค้า & คำนวณยอด
    Logic->>DB: 3. บันทึก QT (สถานะ: รอการตัดสินใจ, ยังไม่ตัดสต็อก)

    Sales->>UI: 4. ออกใบแจ้งหนี้ (INV) + เลือก pay_first หรือ ship_first
    UI->>Logic: 5. ตรวจสอบยอดคงเหลือในคลัง
    Logic->>DB: 6. SELECT stock_qty FROM products
    alt สต็อกไม่พอ
        Logic-->>UI: แจ้งเตือน "สต็อกไม่เพียงพอ"
    else สต็อกเพียงพอ
        Logic->>DB: UPDATE products (หักสต็อกทันที) & INSERT stock_movements
        Logic->>DB: บันทึก INV (ล็อกค่า VAT Snapshot)
        alt เงื่อนไข pay_first (รับเงินก่อนส่งของ)
            Sales->>UI: ฝ่ายขายออกใบเสร็จรับเงิน (RE) อ้างอิง INV
            UI->>DB: บันทึก RE (ชำระเงินแล้ว / รอคลังจัดส่ง)
            WH->>UI: ฝ่ายคลังอนุมัติออกใบส่งของ (DO) อ้างอิง RE
            UI->>DB: บันทึก DO (สถานะ: เสร็จสิ้น)
        else เงื่อนไข ship_first (ส่งของก่อนรับเงิน - เครดิต)
            WH->>UI: ฝ่ายคลังอนุมัติออกใบส่งของ (DO) อ้างอิง INV
            UI->>DB: บันทึก DO (จัดส่งแล้ว / รอชำระเงิน)
            Sales->>UI: ฝ่ายขายรับเงินออกใบเสร็จ (RE) อ้างอิง DO
            UI->>DB: บันทึก RE (สถานะ: เสร็จสิ้น)
        end
    end
```

---

### 3.2 Sequence Diagram ที่ 2: กระบวนการยกเลิกเอกสารและดึงสต็อกคืนคลังอัตโนมัติ (Void & Auto Stock Return)

#### โค้ด PlantUML (SD-02)
```plantuml
@startuml
skinparam maxMessageSize 180
skinparam shadowing false

actor "ฝ่ายขาย\n(Sales)" as Sales
participant "SalesView (UI)" as UI
participant "VoidController\n(App Logic)" as Logic
database "PostgreSQL Database" as DB

Sales -> UI : 1. เลือกเอกสารที่ต้องการยกเลิก และกรอกสาเหตุการยกเลิก (void_reason)
activate UI
UI -> Logic : 2. ส่งคำสั่ง handleVoidDocument(docId, reason)
activate Logic
Logic -> DB : 3. ตรวจสอบสถานะเอกสารและค่า is_stock_deducted
activate DB
DB --> Logic : 4. ส่งคืนข้อมูลเอกสารและรายการสินค้า (items)
deactivate DB

alt เอกสารเคยตัดสต็อกไว้แล้ว (เช่น INV, DO, หรือ RE ที่รอจัดส่ง)
    Logic -> DB : 5a. UPDATE products SET stock_qty = stock_qty + item.qty (บวกสต็อกคืน)
    Logic -> DB : 6a. INSERT stock_movements (type='VOID_RETURN', note=reason, actor=Sales)
    Logic -> DB : 7a. UPDATE documents SET status='ยกเลิก', is_stock_deducted=false, void_reason=reason
    DB --> Logic : 8a. ยืนยันคืนสต็อกและยกเลิกบิลสำเร็จ
    Logic --> UI : 9a. แจ้งผล "ยกเลิกเอกสารและบวกสต็อกคืนเข้าคลังเรียบร้อยแล้ว"
else เอกสารยังไม่เคยตัดสต็อก (เช่น ใบเสนอราคา QT)
    Logic -> DB : 5b. UPDATE documents SET status='ยกเลิก', void_reason=reason
    DB --> Logic : 6b. ยืนยันการเปลี่ยนสถานะ
    Logic --> UI : 7b. แจ้งผล "เปลี่ยนสถานะเอกสารเป็นยกเลิกแล้ว"
end

UI --> Sales : 10. อัปเดตตารางเอกสารและแสดง Toast แจ้งเตือน
deactivate Logic
deactivate UI
@enduml
```

---

### 3.3 Sequence Diagram ที่ 3: การจัดการคลังสินค้า (รับเข้า / แก้ไขสต็อกที่คีย์ผิด / บันทึกเคลม) พร้อมบันทึกผู้เช็คสต็อก

#### โค้ด PlantUML (SD-03)
```plantuml
@startuml
skinparam maxMessageSize 180
skinparam shadowing false

actor "ฝ่ายคลังสินค้า\n(Warehouse)" as WH
participant "WarehouseView (UI)" as UI
participant "InventoryController\n(App Logic)" as Logic
database "PostgreSQL Database" as DB

alt กรณีที่ 1: รับสินค้าเข้าคลัง (+ รับเข้า)
    WH -> UI : 1a. เลือกสินค้า ระบุจำนวนรับเข้า, ชื่อผู้ตรวจเช็ค และหมายเหตุ
    UI -> Logic : 2a. handleAddStock(sku, qty, note, checkerName)
    Logic -> DB : 3a. UPDATE products SET stock_qty = stock_qty + qty
    Logic -> DB : 4a. INSERT stock_movements (type='STOCK_IN', change_qty=+qty, performed_by=checkerName, note=note)
    DB --> UI : 5a. แสดงผลรับสินค้าเข้าคลังสำเร็จ

else กรณีที่ 2: แก้ไขยอดสต็อกเมื่อคีย์ผิด หรือตรวจนับจริงไม่ตรง (Stock Adjustment)
    WH -> UI : 1b. เลือกรูปแบบ (ปรับลด / ปรับเพิ่ม / ตั้งยอดใหม่)\nพร้อมบังคับกรอก "เหตุผล" และ "ชื่อผู้เช็คสต็อก"
    UI -> Logic : 2b. handleAdjustStock(sku, adjustMode, qtyInput, reason, checkerName)
    Logic -> Logic : 3b. คำนวณผลต่าง (change_qty) และยอดคงเหลือใหม่ (newStock)
    Logic -> DB : 4b. UPDATE products SET stock_qty = newStock
    Logic -> DB : 5b. INSERT stock_movements (type='ADJUST_ADD/SUBTRACT', change_qty, performed_by=checkerName, note=reason)
    DB --> UI : 6b. แสดงผลปรับปรุงยอดสต็อกและบันทึกประวัติผู้ตรวจเช็ค

else กรณีที่ 3: บันทึกเคลม / สินค้าตีกลับ (Claim Management)
    WH -> UI : 1c. เลือกประเภทเคลม (คืนสต็อกพร้อมขาย หรือ ตัดเป็นของเสียชำรุด)\nพร้อมบังคับกรอก "เหตุผลเคลม" และ "ชื่อผู้ตรวจเช็ค"
    UI -> Logic : 2c. handleRecordClaim(sku, qty, claimMode, reason, checkerName)
    alt คืนสต็อกพร้อมขาย [claimMode == 'restock']
        Logic -> DB : 3c-1. UPDATE products SET stock_qty = stock_qty + qty
        Logic -> DB : 4c-1. INSERT stock_movements (type='CLAIM_RESTOCK', change_qty=+qty, note=reason)
    else ตัดสต็อกของเสียชำรุด [claimMode == 'damaged']
        Logic -> DB : 3c-2. UPDATE products SET stock_qty = stock_qty - qty, damaged_qty = damaged_qty + qty
        Logic -> DB : 4c-2. INSERT stock_movements (type='CLAIM_DAMAGED', change_qty=-qty, note=reason)
    end
    DB --> UI : 5c. แสดงผลบันทึกเคลมสำเร็จ
end
@enduml
```

---

### 3.4 Sequence Diagram ที่ 4: ผู้บริหารดูแดชบอร์ด (กรองปี/เดือนยอดค้างชำระ + โหมด Read-Only) และส่งออกรายงาน Excel

#### โค้ด PlantUML (SD-04)
```plantuml
@startuml
skinparam maxMessageSize 180
skinparam shadowing false

actor "ผู้บริหาร\n(Executive)" as Exec
participant "DashboardView &\nReportsView (UI)" as UI
participant "AnalyticsController" as Logic
database "PostgreSQL Database" as DB

Exec -> UI : 1. เปิดหน้าแดชบอร์ด เลือกปีของยอดขายสะสม (2026/2025/2024)\nและเลือกเดือนของการ์ด "ยอดรอรับชำระเงิน" (รวมทั้งหมด / รายเดือน)
activate UI
UI -> Logic : 2. คำนวณยอดขายตามปี, กรองบิลค้างชำระ (INV/DO ที่ยังไม่จ่ายเงิน)\nและคำนวณกราฟเปรียบเทียบ 6 เดือนล่าสุดย้อนหลัง 3 ปี
Logic -> DB : 3. SELECT ข้อมูลเอกสารการขายและสต็อกคงคลัง
DB --> UI : 4. แสดง KPI 4 การ์ด และกราฟเปรียบเทียบ

opt ผู้บริหารคลิกที่การ์ด "ยอดรอรับชำระเงิน" / "เอกสารรอดำเนินการ" / "สินค้าใกล้หมด"
    Exec -> UI : 5. คลิกการ์ดเพื่อเจาะดูรายละเอียด
    UI -> UI : 6. เปิดหน้าเอกสารหรือคลังสินค้าในโหมด Read-Only\n(ซ่อนปุ่มสร้าง/แก้ไข/ยกเลิกทั้งหมด)
end

Exec -> UI : 7. เปิดเมนู "รายงาน" เลือกหมวดรายงาน (1 ใน 6 หมวด) กรองเดือน/วันที่ และกด "Export Excel"
UI -> Logic : 8. จัดเตรียมตารางสรุปผลและเติมรหัส UTF-8 BOM (\\uFEFF)
Logic --> Exec : 9. ดาวน์โหลดไฟล์รายงาน .csv เปิดใน Microsoft Excel ได้ทันที
deactivate UI
@enduml
```

---

## ส่วนที่ 4: การออกแบบฐานข้อมูลและแผนภาพความสัมพันธ์ข้อมูล (ER Diagram & Schema)

> **จุดสำคัญที่สอดคล้องกับโค้ดหน้าเว็บ 100%:**
> 1. ตาราง `products` เก็บเฉพาะ **`unit_price` (ราคาขายต่อหน่วย)**, **`stock_qty`**, **`min_reorder_qty`**, และ **`damaged_qty`** (ตัดคอลัมน์ต้นทุนเฉลี่ยออกเพื่อให้ตรงตามขอบเขตระบบจัดการสต็อกและเอกสารการขาย)
> 2. ตาราง `documents` เพิ่มคอลัมน์ **`flow_condition`** (`'pay_first'` | `'ship_first'`) และเก็บ **`vat_condition`** แยกไว้ในเอกสารแต่ละใบเพื่อทำหน้าที่เป็น Historical Snapshot
> 3. ตาราง `stock_movements` รองรับทั้งการรับเข้า, ตัดขาย, คืนสต็อก Void, ปรับยอดเช็คสต็อก (`ADJUST_ADD` / `ADJUST_SUBTRACT`) และเคลมสินค้า พร้อมเก็บผู้ตรวจเช็ค (`performed_by`) และเหตุผล (`note`)

### 4.1 โค้ด Mermaid สำหรับ ER Diagram
```mermaid
erDiagram
    USERS ||--o{ DOCUMENTS : "creates / voids"
    USERS ||--o{ STOCK_MOVEMENTS : "checks / performs"
    CUSTOMERS ||--o{ DOCUMENTS : "places order"
    DOCUMENTS ||--o{ DOCUMENT_ITEMS : "contains"
    DOCUMENTS |o--o{ DOCUMENTS : "refers to (ref_doc_id)"
    PRODUCTS ||--o{ DOCUMENT_ITEMS : "listed in"
    PRODUCTS ||--o{ STOCK_MOVEMENTS : "tracks stock"
    DOCUMENTS |o--o{ STOCK_MOVEMENTS : "triggers"

    USERS {
        varchar(20) user_id PK "รหัสผู้ใช้ เช่น U-001"
        varchar(100) full_name "ชื่อ-นามสกุล"
        varchar(100) email UK "อีเมลเข้าสู่ระบบ"
        varchar(255) password_hash "รหัสผ่านเข้ารหัส"
        varchar(20) role "Admin | Executive | Sales | Warehouse"
        varchar(20) status "ACTIVE | SUSPENDED"
        timestamp created_at "วันที่สร้างบัญชี"
    }

    CUSTOMERS {
        varchar(20) customer_id PK "รหัสลูกค้า เช่น CUST-001"
        varchar(150) company_name "ชื่อบริษัท / โรงเรียน / หน่วยงาน"
        varchar(50) customer_type "นิติบุคคล | ราชการ | บุคคลธรรมดา"
        varchar(13) tax_id "เลขประจำตัวผู้เสียภาษี 13 หลัก"
        varchar(20) vat_condition "vat_out | vat_in | no_vat"
        varchar(100) contact_person "ชื่อผู้ติดต่อ"
        varchar(30) phone "เบอร์โทรศัพท์"
        text address "ที่อยู่จัดส่ง/ออกใบกำกับ"
        int credit_term_days "เครดิตเทอม (วัน)"
        timestamp created_at "วันที่บันทึก"
    }

    PRODUCTS {
        varchar(20) sku_id PK "รหัสสินค้า เช่น SKU-A01"
        varchar(150) product_name "ชื่อสินค้าเครื่องเขียน"
        varchar(80) category "หมวดหมู่สินค้า"
        varchar(30) unit "หน่วยนับ (กล่อง / แพ็ค / โหล)"
        numeric(12_2) unit_price "ราคาขายต่อหน่วย (บาท)"
        int stock_qty "จำนวนสต็อกคงเหลือปัจจุบัน"
        int min_reorder_qty "จุดสั่งซื้อขั้นต่ำ (Min Reorder Point)"
        int damaged_qty "จำนวนสินค้าของเสียเคลมสะสม"
        timestamp updated_at "วันเวลาที่อัปเดตล่าสุด"
    }

    DOCUMENTS {
        varchar(25) doc_id PK "เลขที่เอกสาร เช่น INV-2026-008"
        int workflow_step "ลำดับขั้นตอน 1 ถึง 4"
        varchar(10) doc_type_code "QT | INV | RE | DO"
        varchar(25) ref_doc_id FK "เลขเอกสารต้นทางที่อ้างอิง (Nullable)"
        varchar(20) customer_id FK "รหัสลูกค้า"
        varchar(20) vat_condition "Snapshot ภาษี ณ วันออกบิล (vat_out | vat_in | no_vat)"
        varchar(20) flow_condition "pay_first (รับเงินก่อนส่ง) | ship_first (ส่งก่อนรับเงิน)"
        numeric(12_2) subtotal "มูลค่าก่อนภาษี"
        numeric(12_2) vat_amount "ยอดภาษีมูลค่าเพิ่ม 7%"
        numeric(12_2) grand_total "ยอดรวมสุทธิ"
        varchar(60) status "สถานะเอกสารปัจจุบัน"
        boolean is_stock_deducted "สถานะการตัดสต็อกของบิลนี้"
        text void_reason "สาเหตุการยกเลิกเอกสาร (กรณี Void)"
        varchar(20) created_by FK "รหัสผู้ทำรายการ"
        date issue_date "วันที่ออกเอกสาร"
        timestamp created_at "เวลาที่บันทึก"
    }

    DOCUMENT_ITEMS {
        serial item_id PK "รหัสรายการบรรทัด"
        varchar(25) doc_id FK "เลขที่เอกสาร"
        varchar(20) sku_id FK "รหัสสินค้า"
        int quantity "จำนวนที่ขาย"
        numeric(12_2) unit_price "ราคาขายต่อหน่วย ณ วันออกบิล"
        numeric(12_2) line_total "ยอดรวมรายบรรทัด"
    }

    STOCK_MOVEMENTS {
        serial log_id PK "รหัสประวัติความเคลื่อนไหว"
        varchar(20) sku_id FK "รหัสสินค้า"
        varchar(30) movement_type "STOCK_IN | STOCK_OUT | VOID_RETURN | ADJUST_ADD | ADJUST_SUBTRACT | CLAIM_RESTOCK | CLAIM_DAMAGED"
        int change_qty "จำนวนที่เปลี่ยนแปลง (+ หรือ -)"
        varchar(25) ref_doc_id FK "เลขเอกสารอ้างอิง (INV / PO / ADJ / CLAIM)"
        varchar(100) checker_name "ชื่อผู้ตรวจเช็คสต็อก / ผู้ทำรายการ"
        varchar(20) performed_by FK "รหัสผู้ใช้ระบบ"
        text note "เหตุผล / หมายเหตุการตรวจสอบ (บังคับระบุ)"
        timestamp created_at "วันและเวลาที่ทำรายการ"
    }
```

### 4.2 โค้ด PlantUML สำหรับ ER Diagram
```plantuml
@startuml
!theme plain
hide circle
skinparam linetype ortho
skinparam packageStyle rectangle

entity "users (ผู้ใช้งานระบบ)" as users {
  * **user_id** : VARCHAR(20) <<PK>>
  --
  * full_name : VARCHAR(100)
  * email : VARCHAR(100) <<UNIQUE>>
  * password_hash : VARCHAR(255)
  * role : VARCHAR(20) [Admin, Executive, Sales, Warehouse]
  * status : VARCHAR(20) [ACTIVE, SUSPENDED]
  created_at : TIMESTAMP
}

entity "customers (ข้อมูลลูกค้า)" as customers {
  * **customer_id** : VARCHAR(20) <<PK>>
  --
  * company_name : VARCHAR(150)
  * customer_type : VARCHAR(50)
  * tax_id : VARCHAR(13)
  * vat_condition : VARCHAR(20) [vat_out, vat_in, no_vat]
  contact_person : VARCHAR(100)
  phone : VARCHAR(30)
  address : TEXT
  credit_term_days : INT
  created_at : TIMESTAMP
}

entity "products (คลังสินค้าเครื่องเขียน)" as products {
  * **sku_id** : VARCHAR(20) <<PK>>
  --
  * product_name : VARCHAR(150)
  * category : VARCHAR(80)
  * unit : VARCHAR(30)
  * unit_price : NUMERIC(12,2)
  * stock_qty : INT
  * min_reorder_qty : INT
  * damaged_qty : INT
  updated_at : TIMESTAMP
}

entity "documents (เอกสารธุรกิจ 4 ขั้นตอน)" as documents {
  * **doc_id** : VARCHAR(25) <<PK>>
  --
  * workflow_step : INT [1..4]
  * doc_type_code : VARCHAR(10) [QT, INV, RE, DO]
  ref_doc_id : VARCHAR(25) <<FK>>
  * customer_id : VARCHAR(20) <<FK>>
  * vat_condition : VARCHAR(20) [Historical Snapshot]
  * flow_condition : VARCHAR(20) [pay_first, ship_first]
  * subtotal : NUMERIC(12,2)
  * vat_amount : NUMERIC(12,2)
  * grand_total : NUMERIC(12,2)
  * status : VARCHAR(60)
  * is_stock_deducted : BOOLEAN
  void_reason : TEXT
  * created_by : VARCHAR(20) <<FK>>
  * issue_date : DATE
  created_at : TIMESTAMP
}

entity "document_items (รายการสินค้าในเอกสาร)" as doc_items {
  * **item_id** : SERIAL <<PK>>
  --
  * doc_id : VARCHAR(25) <<FK>>
  * sku_id : VARCHAR(20) <<FK>>
  * quantity : INT
  * unit_price : NUMERIC(12,2)
  * line_total : NUMERIC(12,2)
}

entity "stock_movements (ประวัติเช็คสต็อกและความเคลื่อนไหว)" as stock_logs {
  * **log_id** : SERIAL <<PK>>
  --
  * sku_id : VARCHAR(20) <<FK>>
  * movement_type : VARCHAR(30)
  * change_qty : INT
  ref_doc_id : VARCHAR(25) <<FK>>
  * checker_name : VARCHAR(100)
  * performed_by : VARCHAR(20) <<FK>>
  * note : TEXT
  created_at : TIMESTAMP
}

customers ||--o{ documents : "สั่งซื้อ / ออกเอกสารให้"
users ||--o{ documents : "สร้าง / อนุมัติ / ยกเลิก"
documents |o--o{ documents : "อ้างอิงสเต็ปก่อนหน้า (ref_doc_id)"
documents ||--|{ doc_items : "ประกอบด้วยรายการย่อย"
products ||--o{ doc_items : "อ้างอิงสินค้า"
products ||--o{ stock_logs : "ปรับยอดสต็อก (+/-)"
documents |o--o{ stock_logs : "ตัดสต็อก (INV) / คืนสต็อก (Void)"
users ||--o{ stock_logs : "ผู้ตรวจเช็ค / ทำรายการ"
@enduml
```

### 4.3 สคริปต์สร้างตารางฐานข้อมูล PostgreSQL (DDL Script)
```sql
-- 1. ตารางผู้ใช้งานระบบ (RBAC 4 Roles)
CREATE TABLE users (
    user_id VARCHAR(20) PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('Admin', 'Executive', 'Sales', 'Warehouse')),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. ตารางข้อมูลลูกค้า (พร้อมเงื่อนไข VAT 3 รูปแบบ)
CREATE TABLE customers (
    customer_id VARCHAR(20) PRIMARY KEY,
    company_name VARCHAR(150) NOT NULL,
    customer_type VARCHAR(50) NOT NULL DEFAULT 'นิติบุคคล',
    tax_id VARCHAR(13) NOT NULL,
    vat_condition VARCHAR(20) NOT NULL DEFAULT 'vat_out' CHECK (vat_condition IN ('vat_out', 'vat_in', 'no_vat')),
    contact_person VARCHAR(100),
    phone VARCHAR(30) NOT NULL,
    address TEXT,
    credit_term_days INT DEFAULT 30,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. ตารางสินค้าคงคลัง (ตรงตามหน้าคลังสินค้า 100%)
CREATE TABLE products (
    sku_id VARCHAR(20) PRIMARY KEY,
    product_name VARCHAR(150) NOT NULL,
    category VARCHAR(80) NOT NULL,
    unit VARCHAR(30) NOT NULL,
    unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    stock_qty INT NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
    min_reorder_qty INT NOT NULL DEFAULT 10,
    damaged_qty INT NOT NULL DEFAULT 0 CHECK (damaged_qty >= 0),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. ตารางเอกสารธุรกิจ (รองรับทั้งรับเงินก่อนส่งของ และ เครดิตส่งของก่อนรับเงิน)
CREATE TABLE documents (
    doc_id VARCHAR(25) PRIMARY KEY,
    workflow_step INT NOT NULL CHECK (workflow_step BETWEEN 1 AND 4),
    doc_type_code VARCHAR(10) NOT NULL CHECK (doc_type_code IN ('QT', 'INV', 'RE', 'DO')),
    ref_doc_id VARCHAR(25) REFERENCES documents(doc_id) ON DELETE SET NULL,
    customer_id VARCHAR(20) NOT NULL REFERENCES customers(customer_id),
    vat_condition VARCHAR(20) NOT NULL CHECK (vat_condition IN ('vat_out', 'vat_in', 'no_vat')),
    flow_condition VARCHAR(20) NOT NULL DEFAULT 'pay_first' CHECK (flow_condition IN ('pay_first', 'ship_first')),
    subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
    vat_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    grand_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
    status VARCHAR(60) NOT NULL,
    is_stock_deducted BOOLEAN NOT NULL DEFAULT FALSE,
    void_reason TEXT,
    created_by VARCHAR(20) NOT NULL REFERENCES users(user_id),
    issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. ตารางรายการสินค้าย่อยในเอกสาร
CREATE TABLE document_items (
    item_id SERIAL PRIMARY KEY,
    doc_id VARCHAR(25) NOT NULL REFERENCES documents(doc_id) ON DELETE CASCADE,
    sku_id VARCHAR(20) NOT NULL REFERENCES products(sku_id),
    quantity INT NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    line_total NUMERIC(12, 2) NOT NULL CHECK (line_total >= 0)
);

-- 6. ตารางประวัติเช็คสต็อกและความเคลื่อนไหว (Audit Log)
CREATE TABLE stock_movements (
    log_id SERIAL PRIMARY KEY,
    sku_id VARCHAR(20) NOT NULL REFERENCES products(sku_id),
    movement_type VARCHAR(30) NOT NULL CHECK (
        movement_type IN (
            'STOCK_IN',
            'STOCK_OUT',
            'VOID_RETURN',
            'ADJUST_ADD',
            'ADJUST_SUBTRACT',
            'CLAIM_RESTOCK',
            'CLAIM_DAMAGED'
        )
    ),
    change_qty INT NOT NULL,
    ref_doc_id VARCHAR(25),
    checker_name VARCHAR(100) NOT NULL,
    performed_by VARCHAR(20) NOT NULL REFERENCES users(user_id),
    note TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

---

## ส่วนที่ 5: สรุปรายงานทั้ง 6 หมวดหมู่ในระบบ (สำหรับใช้อธิบายส่วน Output Design)
1. **รายงานเปรียบเทียบยอดขาย (`Sales Comparison`):** เปรียบเทียบยอดขายรายเดือนกับปีที่แล้ว (`YoY`), เดือนก่อนหน้า (`MoM`), หรือเป้าหมาย (`Target`)
2. **รายงานยอดขายและภาษีขาย (`Sales & VAT Report`):** แยกแสดงมูลค่าก่อนภาษี, ยอด VAT 7%, และยอดสุทธิ กรองตาม `VAT นอก`, `VAT ใน`, และ `ไม่มี VAT` ได้
3. **รายงานความเคลื่อนไหวสต็อก (`Stock Movement`):** ตรวจสอบประวัติการรับเข้า, ตัดขาย, แก้ไขสต็อก, เคลม และคืนสต็อกจากการ Void พร้อมชื่อผู้ตรวจเช็ค
4. **รายงานสต็อกคงเหลือ & สั่งซื้อเพิ่ม (`Inventory & Reorder`):** คำนวณมูลค่าสินค้าคงคลังตามราคาขาย และคำนวณจำนวนที่แนะนำให้สั่งซื้อเพิ่มอัตโนมัติสำหรับรายการที่ต่ำกว่าจุดสั่งซื้อขั้นต่ำ
5. **รายงานยอดซื้อลูกค้า & ยอดค้างชำระ (`Customer Billing & Pending AR`):** สรุปยอดชำระแล้วและยอดบิลค้างจ่ายรายลูกค้า (ตรงกับการ์ดใบที่ 2 บนหน้าแดชบอร์ด)
6. **รายงานประวัติยกเลิกบิล (`Void Audit Report`):** ตรวจสอบรายการบิลที่ถูกยกเลิก สาเหตุการยกเลิก และจำนวนสต็อกที่ดึงกลับเข้าคลัง
