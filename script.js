/* ==========================================================================
   Body Scent — script.js (ใช้ร่วมกันทุกหน้า)
   - product.html : โหลด products.json แสดงการ์ด + ปุ่มกรอง mood
   - order.html   : เติม #items / #total จาก URL parameter + ส่งออเดอร์
   - admin.html   : ดึง CSV จาก Google Sheet มาแสดงเป็นตาราง
   แต่ละส่วนทำงานเฉพาะเมื่อหน้านั้นมี element ที่เกี่ยวข้อง
   ========================================================================== */

/* ---------- ค่าตั้งต้น ---------- */
const PRODUCTS_URL = 'products.json';

const ORDER_API_URL =
  'https://script.google.com/macros/s/AKfycbztKmawQA86yjERnO6ujLeQRi31dYnSVFHR2-4_yOGYmD2A2BgfJVCQWe5gE_Td4SIcVg/exec';

const ORDERS_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSEcQkkBpmT3vLKoHakvJYxtkw8Ansl4RVpkkiK877iDsYT5Jml-G9YJWdO1kD0P_N_mQDKz2-nkKFT/pub?gid=0&single=true&output=csv';

const MOODS = [
  { key: 'all',       label: 'ทั้งหมด' },
  { key: 'fresh',     label: 'Fresh' },
  { key: 'sweet',     label: 'Sweet' },
  { key: 'confident', label: 'Confident' },
  { key: 'romance',   label: 'Romance' }
];

const TYPE_LABELS = { spray: 'สเปรย์', rollon: 'โรลออน' };

/* ---------- ตัวช่วยทั่วไป ---------- */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatPrice(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString('th-TH') + ' บาท' : String(value);
}

/* ==========================================================================
   1) product.html
   ========================================================================== */
function initProductPage() {
  const filterBar = document.getElementById('filter-bar');
  const list = document.getElementById('product-list');
  if (!filterBar || !list) return;

  let products = [];
  let activeMood = 'all';

  // ชื่อที่ส่งไปหน้า order: ชื่อสินค้า + ไซส์ (ถ้ามี)
  function itemName(p) {
    return p.size ? p.name + ' ' + p.size : p.name;
  }

  function orderLink(p) {
    return (
      'order.html?item=' + encodeURIComponent(itemName(p)) +
      '&price=' + encodeURIComponent(p.price)
    );
  }

  function buildCard(p) {
    const card = el('article', 'product-card');
    card.dataset.mood = p.mood;

    const media = el('div', 'product-card__media');
    const img = el('img');
    img.src = p.image;
    img.alt = p.name;
    img.loading = 'lazy';
    img.addEventListener('error', () => { img.style.visibility = 'hidden'; });
    media.appendChild(img);

    const body = el('div', 'product-card__body');

    const mood = el('span', 'mood-label product-card__mood');
    mood.appendChild(el('span', 'mood-dot'));
    const moodInfo = MOODS.find((m) => m.key === p.mood);
    mood.appendChild(document.createTextNode(moodInfo ? moodInfo.label : p.mood));

    const name = el('h3', 'product-card__name', p.name);

    const meta = el(
      'p',
      'product-card__meta',
      [TYPE_LABELS[p.type] || p.type, p.size].filter(Boolean).join(' ')
    );

    const footer = el('div', 'product-card__footer');
    footer.appendChild(el('span', 'price', formatPrice(p.price)));

    const buy = el('a', 'btn', 'สั่งซื้อ');
    buy.href = orderLink(p);
    footer.appendChild(buy);

    body.append(mood, name, meta, footer);
    card.append(media, body);
    return card;
  }

  function render() {
    list.replaceChildren();
    const shown = activeMood === 'all'
      ? products
      : products.filter((p) => p.mood === activeMood);

    if (shown.length === 0) {
      list.appendChild(el('p', 'text-muted', 'ไม่พบสินค้าในหมวดนี้'));
      return;
    }
    shown.forEach((p) => list.appendChild(buildCard(p)));
  }

  function updateChips() {
    filterBar.querySelectorAll('.chip').forEach((chip) => {
      chip.setAttribute('aria-pressed', String(chip.dataset.filter === activeMood));
    });
  }

  function setMood(key) {
    activeMood = key;
    updateChips();
    render();
    try {
      const url = new URL(window.location.href);
      if (key === 'all') url.searchParams.delete('mood');
      else url.searchParams.set('mood', key);
      history.replaceState(null, '', url);
    } catch (e) { /* ไม่เป็นไร ถ้าเบราว์เซอร์ไม่ให้แก้ URL */ }
  }

  function buildFilterBar() {
    filterBar.replaceChildren();
    MOODS.forEach((m) => {
      const chip = el('button', 'chip');
      chip.type = 'button';
      chip.dataset.filter = m.key;
      if (m.key !== 'all') {
        chip.dataset.mood = m.key;               // ให้จุดสี mood ขึ้นตามธีม
        chip.appendChild(el('span', 'mood-dot'));
      }
      chip.appendChild(document.createTextNode(m.label));
      chip.addEventListener('click', () => setMood(m.key));
      filterBar.appendChild(chip);
    });
  }

  buildFilterBar();

  // อ่าน ?mood=xxx (ถ้าค่าไม่ถูกต้องให้ใช้ "ทั้งหมด")
  const urlMood = (new URLSearchParams(window.location.search).get('mood') || '').toLowerCase();
  if (MOODS.some((m) => m.key === urlMood)) activeMood = urlMood;
  updateChips();

  list.setAttribute('aria-live', 'polite');
  list.appendChild(el('p', 'text-muted', 'กำลังโหลดสินค้า...'));

  fetch(PRODUCTS_URL)
    .then((res) => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    })
    .then((data) => {
      products = Array.isArray(data) ? data : [];
      render();
    })
    .catch((error) => {
      console.error(error);
      list.replaceChildren(
        el('p', 'text-muted', 'โหลดข้อมูลสินค้าไม่สำเร็จ กรุณารีเฟรชหน้าอีกครั้ง')
      );
    });
}

/* ==========================================================================
   2) order.html
   ========================================================================== */
function initOrderPage() {
  const form = document.getElementById('orderForm');
  if (!form) return;

  // เติมข้อมูลจาก URL parameter ทันทีที่โหลดหน้า
  const params = new URLSearchParams(window.location.search);
  const item = params.get('item');
  const price = params.get('price');

  const itemsField = document.getElementById('items');
  const totalField = document.getElementById('total');

  if (itemsField && item !== null) itemsField.value = item;
  if (totalField && price !== null) totalField.value = price;

  // ส่งออเดอร์
  form.addEventListener('submit', (event) => {
    event.preventDefault();

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const payload = {
      customerName: document.getElementById('customerName').value.trim(),
      contact:      document.getElementById('contact').value.trim(),
      items:        document.getElementById('items').value.trim(),
      total:        document.getElementById('total').value.trim(),
      note:         document.getElementById('note').value.trim()
    };

    const submitBtn = form.querySelector('[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;   // กันกดซ้ำระหว่างส่ง

    fetch(ORDER_API_URL, {
      method: 'POST',
      body: JSON.stringify(payload)
    })
    .then(() => { window.location.href = 'thankyou.html'; })
    .catch(error => {
      console.error(error);
      if (submitBtn) submitBtn.disabled = false;
      alert('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
    });
  });
}

/* ==========================================================================
   3) admin.html
   ========================================================================== */

// แปลง CSV เป็นอาร์เรย์ 2 มิติ (รองรับ "…" ที่มีเครื่องหมายคอมมา, "" แทน ",
// และขึ้นบรรทัดใหม่ภายในช่อง)
function parseCSV(text) {
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);   // ตัด BOM

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  // แถวสุดท้ายที่ไม่มีขึ้นบรรทัดปิดท้าย
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function initAdminPage() {
  const tbody = document.querySelector('#ordersTable tbody');
  if (!tbody) return;

  const COLUMNS = 6;   // วันเวลา, ชื่อลูกค้า, เบอร์โทร/Line, รายการสินค้า, จำนวนเงินรวม, หมายเหตุ

  function showMessage(message) {
    const tr = el('tr');
    const td = el('td', 'text-muted', message);
    td.colSpan = COLUMNS;
    tr.appendChild(td);
    tbody.replaceChildren(tr);
  }

  function formatCell(value, index) {
    // คอลัมน์จำนวนเงิน: ถ้าเป็นตัวเลขให้จัดรูปแบบ
    if (index === 4 && value !== '' && Number.isFinite(Number(value))) {
      return Number(value).toLocaleString('th-TH');
    }
    return value;
  }

  showMessage('กำลังโหลดข้อมูล...');

  fetch(ORDERS_CSV_URL)
    .then((res) => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.text();
    })
    .then((text) => {
      let rows = parseCSV(text)
        .filter((r) => r.some((cell) => cell.trim() !== ''));   // ตัดแถวว่าง

      // แถวแรกเป็นหัวตารางถ้าช่องวันเวลาไม่มีตัวเลขเลย
      if (rows.length > 0 && !/\d/.test(rows[0][0] || '')) rows = rows.slice(1);

      if (rows.length === 0) {
        showMessage('ยังไม่มีรายการสั่งซื้อ');
        return;
      }

      // ชีตเพิ่มแถวใหม่ต่อท้ายเสมอ จึงกลับลำดับให้รายการล่าสุดขึ้นก่อน
      rows.reverse();

      const fragment = document.createDocumentFragment();
      rows.forEach((r) => {
        const tr = el('tr');
        for (let i = 0; i < COLUMNS; i++) {
          // ใช้ textContent เสมอ เพราะข้อมูลมาจากลูกค้า
          tr.appendChild(el('td', '', formatCell((r[i] || '').trim(), i)));
        }
        fragment.appendChild(tr);
      });
      tbody.replaceChildren(fragment);
    })
    .catch((error) => {
      console.error(error);
      showMessage('โหลดข้อมูลออเดอร์ไม่สำเร็จ กรุณารีเฟรชหน้าอีกครั้ง');
    });
}

/* ---------- เริ่มทำงาน ---------- */
function initBodyScent() {
  initProductPage();
  initOrderPage();
  initAdminPage();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initBodyScent);
} else {
  initBodyScent();
}
