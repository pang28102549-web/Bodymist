/* ==========================================================================
   Body Scent — script.js (ใช้ร่วมกันทุกหน้า)
   - product.html : #filter-bar, #product-list
   - order.html   : #orderForm, #customerName, #contact, #items, #total, #note
   - admin.html   : #ordersTable tbody
   ========================================================================== */

(function () {
  'use strict';

  // ---------- ค่าตั้งต้น ----------
  var ORDER_ENDPOINT =
    'https://script.google.com/macros/s/AKfycbyh28oxRvfhz1zIdFRvy6Uqet_OcONZ_5GNF09Fs_zOPHjz1jLWYkq1ZKySfXxnvjCrGQ/exec';

  var ORDERS_CSV_URL =
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vQPSUY4REuYVAqqZ7m0R0aP6s2lQA81t-MsbVSVSCxtY6BOiuxqRnUDKuSHZW4q6AFYGuHkYSPuA--W/pub?output=csv';

  var MOODS = [
    { key: 'all', label: 'ทั้งหมด' },
    { key: 'fresh', label: 'Fresh' },
    { key: 'sweet', label: 'Sweet' },
    { key: 'confident', label: 'Confident' },
    { key: 'romance', label: 'Romance' }
  ];

  // ---------- helper ----------
  function $(selector) {
    return document.querySelector(selector);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function formatPrice(n) {
    return Number(n).toLocaleString('th-TH');
  }

  /* ======================================================================
     1) หน้า product.html
     ====================================================================== */
  function initProductPage() {
    var filterBar = $('#filter-bar');
    var list = $('#product-list');
    if (!filterBar || !list) return;

    var products = [];
    var currentMood = 'all';

    function validMood(m) {
      return MOODS.some(function (x) { return x.key === m; }) ? m : 'all';
    }

    function buildItemName(p) {
      // ชื่อที่ส่งไปหน้า order เช่น "น้ำหอมฉีดตัว Fresh เล็ก 30ml"
      return p.size ? p.name + ' ' + p.size : p.name;
    }

    function buildCard(p) {
      var itemName = buildItemName(p);

      var card = el('article', 'card');
      card.setAttribute('data-mood', p.mood);

      // รูป
      var imgWrap = el('div', 'card__image');
      var img = document.createElement('img');
      img.src = p.image;
      img.alt = itemName;
      img.loading = 'lazy';
      imgWrap.appendChild(img);
      card.appendChild(imgWrap);

      // เนื้อหา
      var body = el('div', 'card__body');

      var moodLabel = el('span', 'mood-label');
      var dot = el('span', 'mood-dot');
      moodLabel.appendChild(dot);
      moodLabel.appendChild(document.createTextNode(p.mood));
      body.appendChild(moodLabel);

      body.appendChild(el('h3', 'card__title', p.name));

      if (p.size) {
        body.appendChild(el('p', 'card__meta', 'ขนาด ' + p.size));
      }

      // footer: ราคา + ปุ่มสั่งซื้อ
      var footer = el('div', 'card__footer');

      var price = el('span', 'price', formatPrice(p.price));
      price.appendChild(el('small', null, 'บาท'));
      footer.appendChild(price);

      var btn = el('a', 'btn btn--accent btn--small', 'สั่งซื้อ');
      btn.href =
        'order.html?item=' + encodeURIComponent(itemName) +
        '&price=' + encodeURIComponent(p.price);
      footer.appendChild(btn);

      body.appendChild(footer);
      card.appendChild(body);
      return card;
    }

    function render() {
      list.innerHTML = '';
      var shown = products.filter(function (p) {
        return currentMood === 'all' || p.mood === currentMood;
      });

      if (!shown.length) {
        list.appendChild(el('p', 'text-center text-muted', 'ไม่พบสินค้า'));
        return;
      }
      shown.forEach(function (p) { list.appendChild(buildCard(p)); });
    }

    function updateButtons() {
      var buttons = filterBar.querySelectorAll('.filter__btn');
      Array.prototype.forEach.call(buttons, function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-mood') === currentMood);
      });
    }

    function setMood(mood) {
      currentMood = validMood(mood);
      updateButtons();
      render();

      // อัปเดต URL ให้แชร์ลิงก์ที่กรองแล้วได้ (ไม่รีโหลดหน้า)
      try {
        var url = new URL(window.location.href);
        if (currentMood === 'all') {
          url.searchParams.delete('mood');
        } else {
          url.searchParams.set('mood', currentMood);
        }
        window.history.replaceState(null, '', url.toString());
      } catch (e) { /* ไม่เป็นไรถ้าทำไม่ได้ */ }
    }

    // สร้างปุ่มกรอง
    filterBar.innerHTML = '';
    MOODS.forEach(function (m) {
      var b = el('button', 'filter__btn', m.label);
      b.type = 'button';
      b.setAttribute('data-mood', m.key);
      b.addEventListener('click', function () { setMood(m.key); });
      filterBar.appendChild(b);
    });

    // โหลดสินค้า
    fetch('products.json')
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        products = data;
        var params = new URLSearchParams(window.location.search);
        currentMood = validMood((params.get('mood') || 'all').toLowerCase());
        updateButtons();
        render();
      })
      .catch(function (error) {
        console.error(error);
        list.innerHTML = '';
        list.appendChild(
          el('p', 'text-center text-muted', 'โหลดข้อมูลสินค้าไม่สำเร็จ กรุณาลองใหม่อีกครั้ง')
        );
      });
  }

  /* ======================================================================
     2) หน้า order.html
     ====================================================================== */
  function initOrderPage() {
    var form = $('#orderForm');
    if (!form) return;

    var itemsInput = $('#items');
    var totalInput = $('#total');

    // อ่านค่าจาก URL แล้วเติมลงฟอร์มอัตโนมัติ (ทั้ง items และ total)
    var params = new URLSearchParams(window.location.search);
    var item = params.get('item');
    var price = params.get('price');

    if (item !== null && itemsInput) itemsInput.value = item;
    if (price !== null && totalInput) totalInput.value = price;

    // กันกดส่งซ้ำ
    var isSubmitting = false;

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (isSubmitting) return;
      isSubmitting = true;

      var payload = {
        customerName: $('#customerName').value.trim(),
        contact: $('#contact').value.trim(),
        items: $('#items').value.trim(),
        total: $('#total').value.trim(),
        note: $('#note').value.trim()
      };

      fetch(ORDER_ENDPOINT, {
        method: 'POST',
        body: JSON.stringify(payload)
      })
      .then(() => { window.location.href = 'thankyou.html'; })
      .catch(error => {
        console.error(error);
        alert('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
        isSubmitting = false;
      });
    });
  }

  /* ======================================================================
     3) หน้า admin.html
     ====================================================================== */

  // parse CSV เอง: รองรับ "..." , "" (escape), คอมม่าและขึ้นบรรทัดใหม่ในเครื่องหมายคำพูด
  function parseCSV(text) {
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;

    // ตัด BOM ถ้ามี
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);

    for (var i = 0; i < text.length; i++) {
      var c = text[i];

      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += c;
        }
      } else if (c === '"') {
        inQuotes = true;
      } else if (c === ',') {
        row.push(field);
        field = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += c;
      }
    }

    // แถวสุดท้ายที่ไม่มี newline ปิดท้าย
    if (field !== '' || row.length) {
      row.push(field);
      rows.push(row);
    }

    return rows;
  }

  function initAdminPage() {
    var tbody = $('#ordersTable tbody');
    if (!tbody) return;

    var COLS = 6;

    function showMessage(msg) {
      tbody.innerHTML = '';
      var tr = document.createElement('tr');
      var td = el('td', 'text-center text-muted', msg);
      td.colSpan = COLS;
      tr.appendChild(td);
      tbody.appendChild(tr);
    }

    showMessage('กำลังโหลดข้อมูล...');

    fetch(ORDERS_CSV_URL)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(function (text) {
        var rows = parseCSV(text);

        // ข้ามแถวหัวตาราง (ถ้ามี) และแถวว่าง
        var header = rows.length ? rows[0].join('').toLowerCase() : '';
        var hasHeader = /วัน|เวลา|date|time|customer|ชื่อ|timestamp/.test(header);
        var data = (hasHeader ? rows.slice(1) : rows).filter(function (r) {
          return r.some(function (cell) { return cell.trim() !== ''; });
        });

        if (!data.length) {
          showMessage('ยังไม่มีคำสั่งซื้อ');
          return;
        }

        // ล่าสุดขึ้นก่อน (Apps Script เพิ่มแถวต่อท้ายเสมอ จึงกลับลำดับ)
        data.reverse();

        tbody.innerHTML = '';
        data.forEach(function (r) {
          var tr = document.createElement('tr');
          for (var i = 0; i < COLS; i++) {
            // ใช้ textContent เสมอ เพื่อกัน HTML/สคริปต์ที่ลูกค้าพิมพ์เข้ามา
            tr.appendChild(el('td', null, r[i] !== undefined ? r[i] : ''));
          }
          tbody.appendChild(tr);
        });
      })
      .catch(function (error) {
        console.error(error);
        showMessage('โหลดข้อมูลคำสั่งซื้อไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      });
  }

  /* ======================================================================
     เริ่มทำงาน: แต่ละฟังก์ชันจะทำงานเฉพาะหน้าที่มี element ของตัวเอง
     ====================================================================== */
  function init() {
    initProductPage();
    initOrderPage();
    initAdminPage();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
