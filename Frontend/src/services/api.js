// ตัวจัดการเชื่อมต่อ API ระหว่าง Frontend (React) กับ Backend (FastAPI + SQLModel)
// - โหมด Production / Docker (ผ่าน Nginx Reverse Proxy พอร์ต 9000): ใช้ Relative Path '' (ยิงเข้า /api/...)
// - โหมดพัฒนาบนเครื่อง (npm run dev): ยิงไปที่ http://127.0.0.1:8000 อัตโนมัติ
const API_BASE_URL =
  import.meta.env.VITE_API_URL !== undefined
    ? import.meta.env.VITE_API_URL
    : import.meta.env.DEV
    ? 'http://127.0.0.1:8000'
    : '';
const TOKEN_STORAGE_KEY = 'mangkang_access_token';

export const getStoredToken = () => localStorage.getItem(TOKEN_STORAGE_KEY);

export const saveStoredToken = (token) => {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
};

export const clearStoredToken = () => {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
};

function getAuthHeaders(includeJson = true) {
  const token = getStoredToken();
  const headers = {};
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function parseResponseOrThrow(response, fallbackMessage) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || fallbackMessage);
  }
  return data;
}

// ==============================================================================
// 1. Authentication API (Login & Session)
// ==============================================================================
export async function loginApi(email, password) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    throw new Error(
      'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ Backend ได้ กรุณาตรวจสอบว่าบริการ API กำลังทำงานอยู่'
    );
  }

  return parseResponseOrThrow(response, 'เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
}

export async function getMeApi(token) {
  const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error('เซสชันหมดอายุ');
  }
  return response.json();
}

// ==============================================================================
// 2. User Management API (เชื่อมหน้าผู้ใช้งานระบบ AdminView <-> ตาราง users)
// ==============================================================================
export async function fetchUsersApi() {
  const response = await fetch(`${API_BASE_URL}/api/users`, {
    method: 'GET',
    headers: getAuthHeaders(false),
  });
  return parseResponseOrThrow(response, 'ไม่สามารถดึงรายชื่อผู้ใช้งานจากฐานข้อมูลได้');
}

export async function createUserApi(payload) {
  const response = await fetch(`${API_BASE_URL}/api/users`, {
    method: 'POST',
    headers: getAuthHeaders(true),
    body: JSON.stringify(payload),
  });
  return parseResponseOrThrow(response, 'ไม่สามารถเพิ่มผู้ใช้งานใหม่ได้');
}

export async function updateUserApi(userId, payload) {
  const response = await fetch(`${API_BASE_URL}/api/users/${encodeURIComponent(userId)}`, {
    method: 'PUT',
    headers: getAuthHeaders(true),
    body: JSON.stringify(payload),
  });
  return parseResponseOrThrow(response, 'ไม่สามารถบันทึกการแก้ไขข้อมูลผู้ใช้งานได้');
}

export async function toggleUserStatusApi(userId) {
  const response = await fetch(
    `${API_BASE_URL}/api/users/${encodeURIComponent(userId)}/toggle-status`,
    {
      method: 'PATCH',
      headers: getAuthHeaders(false),
    }
  );
  return parseResponseOrThrow(response, 'ไม่สามารถเปลี่ยนสถานะผู้ใช้งานได้');
}

// ==============================================================================
// 3. Customer Management API (เชื่อมหน้าข้อมูลลูกค้า CustomersView <-> ตาราง customers)
// ==============================================================================
function toCustomerDbPayload(custData) {
  return {
    company_name: (custData.company_name ?? custData.name ?? '').trim(),
    customer_type: custData.customer_type ?? custData.type ?? 'นิติบุคคล',
    tax_id: (custData.tax_id ?? custData.taxId ?? '').trim(),
    vat_condition: custData.vat_condition ?? custData.vatCondition ?? 'vat_out',
    contact_person: (custData.contact_person ?? custData.contactPerson ?? '').trim() || null,
    phone: (custData.phone ?? custData.contact ?? '').trim(),
    address: (custData.address ?? '').trim() || null,
    credit_term_days: Number(custData.credit_term_days ?? custData.creditTerm ?? 30),
  };
}

export async function fetchCustomersApi() {
  const response = await fetch(`${API_BASE_URL}/api/customers`, {
    method: 'GET',
    headers: getAuthHeaders(false),
  });
  return parseResponseOrThrow(response, 'ไม่สามารถดึงข้อมูลลูกค้าจากฐานข้อมูลได้');
}

export async function createCustomerApi(custData) {
  const response = await fetch(`${API_BASE_URL}/api/customers`, {
    method: 'POST',
    headers: getAuthHeaders(true),
    body: JSON.stringify(toCustomerDbPayload(custData)),
  });
  return parseResponseOrThrow(response, 'ไม่สามารถบันทึกข้อมูลลูกค้าใหม่ได้');
}

export async function updateCustomerApi(customerId, custData) {
  const response = await fetch(
    `${API_BASE_URL}/api/customers/${encodeURIComponent(customerId)}`,
    {
      method: 'PUT',
      headers: getAuthHeaders(true),
      body: JSON.stringify(toCustomerDbPayload(custData)),
    }
  );
  return parseResponseOrThrow(response, 'ไม่สามารถบันทึกการแก้ไขข้อมูลลูกค้าได้');
}

// ==============================================================================
// 4. Warehouse & Stock Movement API (เชื่อมหน้าคลังสินค้า <-> ตาราง products & stock_movements)
// ==============================================================================
export async function fetchProductsApi() {
  const response = await fetch(`${API_BASE_URL}/api/products`, {
    method: 'GET',
    headers: getAuthHeaders(false),
  });
  return parseResponseOrThrow(response, 'ไม่สามารถดึงรายการสินค้าคงคลังจากฐานข้อมูลได้');
}

export async function fetchStockMovementsApi() {
  const response = await fetch(`${API_BASE_URL}/api/stock-movements`, {
    method: 'GET',
    headers: getAuthHeaders(false),
  });
  return parseResponseOrThrow(
    response,
    'ไม่สามารถดึงประวัติความเคลื่อนไหวสต็อกจากฐานข้อมูลได้'
  );
}

export async function createProductApi(prodData) {
  const payload = {
    product_name: (prodData.product_name ?? prodData.name ?? '').trim(),
    category: (prodData.category ?? 'กระดาษสำนักงาน').trim(),
    unit: (prodData.unit ?? 'แพ็ค').trim(),
    unit_price: Number(prodData.unit_price ?? prodData.price ?? 0),
    stock_qty: Number(prodData.stock_qty ?? prodData.stock ?? 0),
    min_reorder_qty: Number(prodData.min_reorder_qty ?? prodData.min ?? 10),
  };
  const response = await fetch(`${API_BASE_URL}/api/products`, {
    method: 'POST',
    headers: getAuthHeaders(true),
    body: JSON.stringify(payload),
  });
  return parseResponseOrThrow(response, 'ไม่สามารถสร้างรหัสสินค้าใหม่ (SKU) ได้');
}

export async function stockInProductApi(skuId, { quantity, checker_name, note }) {
  const response = await fetch(
    `${API_BASE_URL}/api/products/${encodeURIComponent(skuId)}/stock-in`,
    {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({
        quantity: Number(quantity),
        checker_name,
        note,
      }),
    }
  );
  return parseResponseOrThrow(response, 'ไม่สามารถบันทึกรับสินค้าเข้าคลังได้');
}

export async function adjustProductStockApi(
  skuId,
  { adjust_mode, quantity, checker_name, reason }
) {
  const response = await fetch(
    `${API_BASE_URL}/api/products/${encodeURIComponent(skuId)}/adjust`,
    {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({
        adjust_mode,
        quantity: Number(quantity),
        checker_name,
        reason,
      }),
    }
  );
  return parseResponseOrThrow(response, 'ไม่สามารถบันทึกการแก้ไขยอดสต็อกได้');
}

export async function recordProductClaimApi(
  skuId,
  { claim_mode, quantity, checker_name, reason }
) {
  const response = await fetch(
    `${API_BASE_URL}/api/products/${encodeURIComponent(skuId)}/claim`,
    {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({
        claim_mode,
        quantity: Number(quantity),
        checker_name,
        reason,
      }),
    }
  );
  return parseResponseOrThrow(response, 'ไม่สามารถบันทึกรายการเคลมสินค้าได้');
}

// ==============================================================================
// 5. Business Document Workflow API (เชื่อมหน้าเอกสารธุรกิจ <-> documents & document_items)
// ==============================================================================
export async function fetchDocumentsApi() {
  const response = await fetch(`${API_BASE_URL}/api/documents`, {
    method: 'GET',
    headers: getAuthHeaders(false),
  });
  return parseResponseOrThrow(response, 'ไม่สามารถดึงรายการเอกสารธุรกิจจากฐานข้อมูลได้');
}

export async function createDocumentApi(docPayload) {
  const payload = {
    doc_type_code: docPayload.doc_type_code ?? docPayload.docTypeCode,
    customer_id: docPayload.customer_id ?? docPayload.customerId,
    issue_date: docPayload.issue_date ?? docPayload.issueDateISO ?? null,
    flow_condition: docPayload.flow_condition ?? docPayload.flowCondition ?? 'pay_first',
    items: (docPayload.items || []).map((it) => ({
      sku_id: it.sku_id ?? it.sku,
      quantity: Number(it.quantity ?? it.qty ?? 1),
    })),
  };
  const response = await fetch(`${API_BASE_URL}/api/documents`, {
    method: 'POST',
    headers: getAuthHeaders(true),
    body: JSON.stringify(payload),
  });
  return parseResponseOrThrow(response, 'ไม่สามารถสร้างเอกสารใหม่ได้');
}

export async function advanceDocumentStepApi(
  sourceDocId,
  { target_type_code, flow_condition, issue_date }
) {
  const response = await fetch(
    `${API_BASE_URL}/api/documents/${encodeURIComponent(sourceDocId)}/advance`,
    {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({
        target_type_code,
        flow_condition: flow_condition || null,
        issue_date: issue_date || null,
      }),
    }
  );
  return parseResponseOrThrow(response, 'ไม่สามารถส่งต่อขั้นตอนเอกสารได้');
}

export async function voidDocumentApi(docId, reason) {
  const response = await fetch(
    `${API_BASE_URL}/api/documents/${encodeURIComponent(docId)}/void`,
    {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({ reason }),
    }
  );
  return parseResponseOrThrow(response, 'ไม่สามารถยกเลิกเอกสารได้');
}

// ==============================================================================
// 6. Executive Dashboard & Monthly Targets API (เชื่อมหน้าแดชบอร์ด <-> ฐานข้อมูลจริง)
// ==============================================================================
export async function fetchDashboardApi() {
  const response = await fetch(`${API_BASE_URL}/api/dashboard`, {
    method: 'GET',
    headers: getAuthHeaders(false),
  });
  return parseResponseOrThrow(response, 'ไม่สามารถดึงข้อมูลสรุปหน้าแดชบอร์ดได้');
}

export async function updateMonthlyTargetsApi({ year, targets, note }) {
  const response = await fetch(`${API_BASE_URL}/api/dashboard/targets`, {
    method: 'PUT',
    headers: getAuthHeaders(true),
    body: JSON.stringify({
      year: String(year),
      targets,
      note: note || '',
    }),
  });
  return parseResponseOrThrow(response, 'ไม่สามารถบันทึกเป้าหมายยอดขายรายเดือนได้');
}

// ==============================================================================
// 7. Business Reports & Excel CSV Export API (เชื่อมหน้ารายงาน 6 หมวด <-> ฐานข้อมูลจริง)
// ==============================================================================
export async function fetchReportsApi() {
  const response = await fetch(`${API_BASE_URL}/api/reports`, {
    method: 'GET',
    headers: getAuthHeaders(false),
  });
  return parseResponseOrThrow(response, 'ไม่สามารถดึงข้อมูลรายงานธุรกิจจากฐานข้อมูลได้');
}

function buildQueryString(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  });
  return sp.toString();
}

export async function fetchStockLedgerApi(params = {}) {
  const qs = buildQueryString(params);
  const response = await fetch(`${API_BASE_URL}/api/reports/stock-ledger?${qs}`, {
    method: 'GET',
    headers: getAuthHeaders(false),
  });
  return parseResponseOrThrow(response, 'ไม่สามารถดึงรายงานความเคลื่อนไหวสต็อกประจำเดือนได้');
}

export async function fetchDocumentsPageApi(params = {}) {
  const qs = buildQueryString(params);
  const response = await fetch(`${API_BASE_URL}/api/documents?${qs}`, {
    method: 'GET',
    headers: getAuthHeaders(false),
  });
  return parseResponseOrThrow(response, 'ไม่สามารถดึงข้อมูลเอกสารแบบแบ่งหน้าได้');
}

export async function fetchProductsPageApi(params = {}) {
  const qs = buildQueryString(params);
  const response = await fetch(`${API_BASE_URL}/api/products?${qs}`, {
    method: 'GET',
    headers: getAuthHeaders(false),
  });
  return parseResponseOrThrow(response, 'ไม่สามารถดึงข้อมูลสินค้าคลังแบบแบ่งหน้าได้');
}

export async function fetchStockMovementsPageApi(params = {}) {
  const qs = buildQueryString(params);
  const response = await fetch(`${API_BASE_URL}/api/stock-movements?${qs}`, {
    method: 'GET',
    headers: getAuthHeaders(false),
  });
  return parseResponseOrThrow(response, 'ไม่สามารถดึงประวัติความเคลื่อนไหวสต็อกแบบแบ่งหน้าได้');
}

export async function fetchCustomersPageApi(params = {}) {
  const qs = buildQueryString(params);
  const response = await fetch(`${API_BASE_URL}/api/customers?${qs}`, {
    method: 'GET',
    headers: getAuthHeaders(false),
  });
  return parseResponseOrThrow(response, 'ไม่สามารถดึงข้อมูลลูกค้าแบบแบ่งหน้าได้');
}

export async function downloadReportCsvApi(params = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      searchParams.set(key, String(val));
    }
  });

  const response = await fetch(
    `${API_BASE_URL}/api/reports/export?${searchParams.toString()}`,
    {
      method: 'GET',
      headers: getAuthHeaders(false),
    }
  );

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.detail || 'ไม่สามารถส่งออกไฟล์รายงาน Excel (.csv) ได้');
  }

  // อ่านชื่อไฟล์ภาษาไทยจาก Content-Disposition (RFC 5987 UTF-8)
  const disposition = response.headers.get('Content-Disposition') || '';
  let filename = `${params.report_type || 'report'}_mangkang.csv`;
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match && utf8Match[1]) {
    try {
      filename = decodeURIComponent(utf8Match[1]);
    } catch {
      // fallback
    }
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return filename;
}
