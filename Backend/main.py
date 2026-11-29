from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException
from sqlmodel import Session, select

from database import (
    Customer,
    Document,
    DocumentItem,
    Product,
    StockMovement,
    User,
    create_db_and_tables,
    get_session,
)


# ทำงานอัตโนมัติตอนเริ่มรันเซิร์ฟเวอร์ FastAPI (แทน @app.on_event("startup") แบบใหม่)
@asynccontextmanager
async def lifespan(app: FastAPI):
    create_db_and_tables()
    yield


app = FastAPI(
    title="Mangkang Flow API",
    description="Backend API ระบบจัดการสต็อกและเอกสารธุรกิจเครื่องเขียน (FastAPI + SQLModel)",
    version="1.0.0",
    lifespan=lifespan,
)

# ตัวแปร Dependency สำหรับขอใช้งาน Database Session ในแต่ละ API เส้นทาง
SessionDep = Annotated[Session, Depends(get_session)]


@app.get("/")
def read_root():
    return {
        "project": "Mangkang Flow Backend",
        "status": "running",
        "docs_url": "/docs",
    }


# ==============================================================================
# ตัวอย่างเส้น API เบื้องต้นสำหรับทดสอบคู่กับ SQLModel (ตามแนวทาง Tutorial)
# ==============================================================================


@app.post("/products/", response_model=Product)
def create_product(product: Product, session: SessionDep):
    existing = session.get(Product, product.sku_id)
    if existing:
        raise HTTPException(status_code=400, detail="รหัสสินค้า SKU นี้มีอยู่ในระบบแล้ว")
    session.add(product)
    session.commit()
    session.refresh(product)
    return product


@app.get("/products/", response_model=list[Product])
def read_products(session: SessionDep):
    products = session.exec(select(Product)).all()
    return products


@app.post("/customers/", response_model=Customer)
def create_customer(customer: Customer, session: SessionDep):
    existing = session.get(Customer, customer.customer_id)
    if existing:
        raise HTTPException(status_code=400, detail="รหัสลูกค้านี้มีอยู่ในระบบแล้ว")
    session.add(customer)
    session.commit()
    session.refresh(customer)
    return customer


@app.get("/customers/", response_model=list[Customer])
def read_customers(session: SessionDep):
    customers = session.exec(select(Customer)).all()
    return customers
