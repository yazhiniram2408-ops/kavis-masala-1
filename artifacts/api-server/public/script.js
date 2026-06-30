// ============================================================
// KAVIS MASALA – Frontend Logic
// ============================================================

let cart = JSON.parse(localStorage.getItem('km_cart') || '[]');
let paymentConfig = { razorpayEnabled: false, razorpayKeyId: null, ownerUpiId: 'kavismasala@upi', ownerName: 'Kavis Masala' };
let selectedPaymentMethod = 'COD';

// ---- INIT ----
document.addEventListener('DOMContentLoaded', async () => {
  await loadPaymentConfig();
  initProductCards();
  initSearch();
  updateCartCount();
  renderCart();
  renderPaymentOptions();

  document.getElementById('cart-icon')?.addEventListener('click', openCart);
  document.getElementById('close-cart')?.addEventListener('click', closeCart);
  document.getElementById('overlay')?.addEventListener('click', closeCart);
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => filterProducts(btn.dataset.filter));
  });
  document.getElementById('productModal')?.addEventListener('click', e => { if (e.target === e.currentTarget) closeModal(); });
  document.getElementById('orderSuccessModal')?.addEventListener('click', e => { if (e.target === e.currentTarget) closeOrderSuccess(); });
});

// ---- PAYMENT CONFIG ----
async function loadPaymentConfig() {
  try {
    const res = await fetch('/api/payments/config');
    if (res.ok) paymentConfig = await res.json();
  } catch {}
}

function renderPaymentOptions() {
  const container = document.getElementById('paymentOptions');
  if (!container) return;
  const opts = [
    { id: 'COD', label: 'Cash on Delivery', icon: 'fa-money-bill-wave', sub: 'Pay when your order arrives', color: '#e67e22' },
    { id: 'UPI', label: 'UPI / GPay / PhonePe', icon: 'fa-mobile-screen', sub: 'Instant payment via any UPI app', color: '#27ae60' },
  ];
  if (paymentConfig.razorpayEnabled) {
    opts.push({ id: 'Razorpay', label: 'Card / NetBanking', icon: 'fa-credit-card', sub: 'Razorpay secure payment', color: '#3b82f6' });
  }
  container.innerHTML = opts.map(o => `
    <label class="payment-opt ${o.id === selectedPaymentMethod ? 'selected' : ''}">
      <input type="radio" name="paymentMethod" value="${o.id}" ${o.id === selectedPaymentMethod ? 'checked' : ''} onchange="selectPayment('${o.id}')">
      <div class="payment-opt-icon" style="color:${o.color}"><i class="fas ${o.icon}"></i></div>
      <div class="payment-opt-info">
        <span class="payment-opt-label">${o.label}</span>
        <span class="payment-opt-sub">${o.sub}</span>
      </div>
      <div class="payment-opt-check"><i class="fas fa-check-circle"></i></div>
    </label>`).join('');
}

function selectPayment(method) {
  selectedPaymentMethod = method;
  document.querySelectorAll('.payment-opt').forEach(el => {
    el.classList.toggle('selected', el.querySelector('input').value === method);
  });
  const upiBox = document.getElementById('upiInstructionBox');
  if (upiBox) upiBox.style.display = method === 'UPI' ? 'block' : 'none';
}

// ---- PAGE NAVIGATION ----
function showPage(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const t = document.getElementById(pageId);
  if (t) { t.classList.add('active'); window.scrollTo({ top: 0, behavior: 'smooth' }); }
}

// ---- PRODUCT CARD INIT ----
function initProductCards() {
  document.querySelectorAll('.product-card').forEach(card => {
    const minus = card.querySelector('.qty-minus');
    const plus = card.querySelector('.qty-plus');
    const qtyInput = card.querySelector('.qty-input');
    const addBtn = card.querySelector('.add-to-cart');
    const buyBtn = card.querySelector('.buy-now');
    const img = card.querySelector('img');
    const name = card.querySelector('h3')?.textContent?.trim() || '';
    const priceText = card.querySelector('.price')?.textContent?.trim() || '₹0';
    const price = parseInt(priceText.replace(/[^\d]/g, '')) || 0;
    const imgSrc = img?.src || '';

    minus?.addEventListener('click', e => { e.stopPropagation(); if (parseInt(qtyInput.value) > 1) qtyInput.value = parseInt(qtyInput.value) - 1; });
    plus?.addEventListener('click', e => { e.stopPropagation(); qtyInput.value = parseInt(qtyInput.value) + 1; });
    addBtn?.addEventListener('click', e => { e.stopPropagation(); addToCart({ name, price, imgSrc, qty: parseInt(qtyInput.value) || 1 }); qtyInput.value = 1; });
    buyBtn?.addEventListener('click', e => { e.stopPropagation(); addToCart({ name, price, imgSrc, qty: parseInt(qtyInput.value) || 1 }); qtyInput.value = 1; openCart(); });
    card.addEventListener('click', () => openProductModal({ name, price, imgSrc }));
  });
}

// ---- CART LOGIC ----
function addToCart({ name, price, imgSrc, qty }) {
  const existing = cart.find(i => i.name === name);
  if (existing) existing.qty += qty;
  else cart.push({ name, price, imgSrc, qty });
  saveCart(); renderCart(); showToast(`${name} added!`, 'success');
}

function saveCart() { localStorage.setItem('km_cart', JSON.stringify(cart)); updateCartCount(); }

function updateCartCount() {
  const t = cart.reduce((s, i) => s + i.qty, 0);
  document.getElementById('cart-count').textContent = t;
}

function renderCart() {
  const container = document.getElementById('cart-items');
  if (!container) return;
  if (cart.length === 0) {
    container.innerHTML = `<div class="cart-empty"><i class="fas fa-shopping-cart"></i><p>Your cart is empty</p></div>`;
    document.getElementById('cart-total').textContent = '0';
    return;
  }
  container.innerHTML = cart.map((item, idx) => `
    <div class="cart-item">
      <img src="${item.imgSrc}" alt="${item.name}" onerror="this.src='https://via.placeholder.com/60x60?text=🌶️'">
      <div class="cart-item-info">
        <div class="cart-item-name">${item.name}</div>
        <div class="cart-item-price">₹${item.price} × ${item.qty} = ₹${item.price * item.qty}</div>
      </div>
      <div class="cart-item-qty">
        <button onclick="changeCartQty(${idx}, -1)">−</button>
        <span>${item.qty}</span>
        <button onclick="changeCartQty(${idx}, 1)">+</button>
      </div>
      <button class="remove-item" onclick="removeCartItem(${idx})"><i class="fas fa-trash-alt"></i></button>
    </div>`).join('');
  document.getElementById('cart-total').textContent = cart.reduce((s, i) => s + i.price * i.qty, 0);
}

function changeCartQty(idx, delta) { cart[idx].qty += delta; if (cart[idx].qty <= 0) cart.splice(idx, 1); saveCart(); renderCart(); }
function removeCartItem(idx) { cart.splice(idx, 1); saveCart(); renderCart(); }
function openCart() { document.getElementById('cart-panel').classList.add('active'); document.getElementById('overlay').classList.add('active'); renderCart(); renderPaymentOptions(); }
function closeCart() { document.getElementById('cart-panel').classList.remove('active'); document.getElementById('overlay').classList.remove('active'); }

// ---- ORDER PLACEMENT ----
async function placeOrder() {
  const name = document.getElementById('customerName').value.trim();
  const phone = document.getElementById('customerPhone').value.trim();
  const address = document.getElementById('customerAddress').value.trim();

  if (!name || !phone || !address) { showToast('Fill in your name, phone and address.', 'error'); return; }
  if (cart.length === 0) { showToast('Cart is empty!', 'error'); return; }
  if (!/^[0-9+\-\s]{7,15}$/.test(phone)) { showToast('Enter a valid phone number.', 'error'); return; }

  const total = cart.reduce((s, i) => s + i.price * i.qty, 0);

  if (selectedPaymentMethod === 'Razorpay') {
    await handleRazorpayPayment({ name, phone, address, total });
    return;
  }

  if (selectedPaymentMethod === 'UPI') {
    await handleUpiAndPlace({ name, phone, address, total });
    return;
  }

  // COD
  await submitOrder({ name, phone, address, total, paymentMethod: 'COD' });
}

async function submitOrder({ name, phone, address, total, paymentMethod, paymentId = null }) {
  const btn = document.getElementById('checkoutBtn');
  btn.disabled = true; btn.textContent = 'Placing Order...';
  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerName: name, phone, address, items: cart, total, paymentMethod, paymentId }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to place order');

    closeCart();
    showOrderSuccess(data.orderId, data.order);
    cart = []; saveCart(); renderCart();
    document.getElementById('customerName').value = '';
    document.getElementById('customerPhone').value = '';
    document.getElementById('customerAddress').value = '';
    notifyOwnerWhatsApp(data.order);
  } catch (err) {
    showToast('Order failed: ' + err.message, 'error');
  } finally {
    btn.disabled = false; btn.textContent = 'Place Order';
  }
}

// UPI payment flow
async function handleUpiAndPlace({ name, phone, address, total }) {
  const orderId = `KM${Date.now()}`;
  const upiLink = `upi://pay?pa=${paymentConfig.ownerUpiId}&pn=${encodeURIComponent(paymentConfig.ownerName)}&am=${total}&cu=INR&tn=${encodeURIComponent('Order ' + orderId)}`;
  const upiBox = document.getElementById('upiInstructionBox');
  if (upiBox) {
    upiBox.innerHTML = `
      <div style="text-align:center;padding:12px 0">
        <p style="font-size:.88rem;color:#666;margin-bottom:10px">Scan or click to pay ₹${total} via UPI</p>
        <img src="https://chart.googleapis.com/chart?chs=160x160&cht=qr&chl=${encodeURIComponent(upiLink)}" style="width:140px;border-radius:8px;border:2px solid #eee">
        <br>
        <a href="${upiLink}" style="display:inline-block;margin-top:10px;padding:8px 20px;background:#27ae60;color:#fff;border-radius:8px;text-decoration:none;font-weight:600;font-size:.88rem">
          <i class="fas fa-mobile-screen"></i> Open UPI App
        </a>
        <p style="font-size:.78rem;color:#999;margin-top:8px">After paying, click "Confirm & Place Order"</p>
        <button onclick="submitOrder({name:'${name.replace(/'/g,"\\'")}',phone:'${phone}',address:'${address.replace(/'/g,"\\'")}',total:${total},paymentMethod:'UPI'})"
          style="width:100%;margin-top:10px;padding:12px;background:#3498db;color:#fff;border:none;border-radius:8px;font-size:.95rem;font-weight:700;cursor:pointer">
          ✅ Confirm & Place Order
        </button>
      </div>`;
    upiBox.style.display = 'block';
  }
  window.open(upiLink, '_blank');
}

// Razorpay payment flow
async function handleRazorpayPayment({ name, phone, address, total }) {
  try {
    const res = await fetch('/api/payments/create-razorpay-order', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: total }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    const rzp = new window.Razorpay({
      key: data.keyId,
      amount: data.amount * 100,
      currency: 'INR',
      name: 'Kavis Masala',
      description: 'Homemade Masala Products',
      order_id: data.razorpayOrderId,
      prefill: { name, contact: phone },
      theme: { color: '#c0392b' },
      handler: async function(response) {
        const verifyRes = await fetch('/api/payments/verify-razorpay', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(response),
        });
        const verifyData = await verifyRes.json();
        if (verifyData.verified) {
          await submitOrder({ name, phone, address, total, paymentMethod: 'Razorpay', paymentId: response.razorpay_payment_id });
        } else {
          showToast('Payment verification failed. Contact us.', 'error');
        }
      },
    });
    rzp.open();
  } catch (err) {
    showToast('Payment error: ' + err.message, 'error');
  }
}

// ---- WHATSAPP OWNER NOTIFICATION ----
function notifyOwnerWhatsApp(order) {
  const items = (order.items || []).map(i => `• ${i.name} ×${i.qty} = ₹${i.price * i.qty}`).join('\n');
  const msg = `🔔 *New Order – Kavis Masala*\n\n` +
    `📋 Order ID: *${order.orderId}*\n` +
    `👤 Customer: ${order.customerName}\n` +
    `📞 Phone: ${order.phone}\n` +
    `📍 Address: ${order.address}\n\n` +
    `📦 Items:\n${items}\n\n` +
    `💰 Total: *₹${order.total}*\n` +
    `💳 Payment: ${order.paymentMethod || 'COD'}\n\n` +
    `_Order placed via kavismasala.com_`;
  window.open(`https://wa.me/919790060710?text=${encodeURIComponent(msg)}`, '_blank');
}

// ---- WHATSAPP CUSTOMER ORDER ----
function sendWhatsAppOrder() {
  if (cart.length === 0) { showToast('Cart is empty!', 'error'); return; }
  const total = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const itemLines = cart.map(i => `• ${i.name} x${i.qty} = ₹${i.price * i.qty}`).join('\n');
  const name = document.getElementById('customerName').value.trim();
  const phone = document.getElementById('customerPhone').value.trim();
  const address = document.getElementById('customerAddress').value.trim();
  let msg = `🛒 *Order – Kavis Masala*\n\n📦 Items:\n${itemLines}\n\n💰 Total: ₹${total}\n`;
  if (name) msg += `👤 Name: ${name}\n`;
  if (phone) msg += `📞 Phone: ${phone}\n`;
  if (address) msg += `📍 Address: ${address}\n`;
  window.open(`https://wa.me/919790060710?text=${encodeURIComponent(msg)}`, '_blank');
}

// ---- ORDER SUCCESS MODAL ----
function showOrderSuccess(orderId, order) {
  document.getElementById('successOrderId').textContent = orderId;
  const trackUrl = `/track.html?id=${orderId}`;
  document.getElementById('trackOrderLink').href = trackUrl;
  document.getElementById('orderSuccessModal').classList.add('active');
}
function closeOrderSuccess() { document.getElementById('orderSuccessModal').classList.remove('active'); }

// ---- PRODUCT MODAL ----
function openProductModal({ name, price, imgSrc }) {
  document.getElementById('modalImg').src = imgSrc;
  document.getElementById('modalTitle').textContent = name;
  document.getElementById('modalPrice').textContent = `₹${price}`;
  document.getElementById('productModal').classList.add('active');
}
function closeModal() { document.getElementById('productModal').classList.remove('active'); }

// ---- SEARCH ----
function initSearch() {
  document.getElementById('searchInput')?.addEventListener('input', e => {
    const q = e.target.value.toLowerCase().trim();
    document.querySelectorAll('.product-card').forEach(card => {
      const n = card.querySelector('h3')?.textContent?.toLowerCase() || '';
      const c = (card.dataset.category || '').toLowerCase();
      card.style.display = (!q || n.includes(q) || c.includes(q)) ? '' : 'none';
    });
    if (q) showPage('products');
  });
}

// ---- CATEGORY FILTER ----
function filterProducts(category) {
  showPage('products');
  document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.filter === category));
  document.querySelectorAll('#products .product-card').forEach(card => {
    const cats = (card.dataset.category || '').toLowerCase().split(' ');
    card.style.display = (!category || category === 'all' || cats.includes(category.toLowerCase())) ? '' : 'none';
  });
}
function showAllProducts() { filterProducts('all'); }

// ---- TOAST ----
let toastTimeout;
function showToast(msg, type = '') {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg; t.className = 'toast' + (type ? ` ${type}` : ''); t.classList.add('show');
  clearTimeout(toastTimeout); toastTimeout = setTimeout(() => t.classList.remove('show'), 3000);
}
