/**
 * PASSO LABS — API compatível com Vercel Functions e execução local.
 * Persistência central: Supabase. Pagamentos: Mercado Pago Orders API.
 * Segredos são lidos exclusivamente das variáveis de ambiente do servidor.
 */
import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 3000);
const BASE_URL = String(process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const MP_ACCESS_TOKEN = process.env.MP_ACCESS_TOKEN || '';
const MP_WEBHOOK_SECRET = process.env.MP_WEBHOOK_SECRET || '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const baseUrlConfigured = process.env.VERCEL !== '1' || /^https:\/\//i.test(BASE_URL);
const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const supabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);
const supabase = supabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { 'X-Client-Info': 'passo-labs-vercel-api' } },
    })
  : null;

const SHOE_SIZES = new Set([34,35,36,37,38,39,40,41,42,43,44]);
const SHIPPING_FREE_FROM = 29900;
const SHIPPING_FEE = 1990;
const COUPONS = Object.freeze({
  PASSO2026: { type: 'percent', value: 10, label: '10% de desconto' },
  BEMVINDO5: { type: 'percent', value: 5, label: '5% de desconto' },
  FRETEGRATIS: { type: 'shipping', value: 100, label: 'Frete grátis' },
});
const STATES = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));
const PRODUCT_IMAGES = {
  1: ['assets/images/produtos/breeze-knit/tenis-01.webp','assets/images/produtos/breeze-knit/tenis-02.webp','assets/images/produtos/breeze-knit/tenis-03.webp'],
  2: ['assets/images/produtos/cloud-walk/tenis-04.webp','assets/images/produtos/cloud-walk/tenis-05.webp','assets/images/produtos/cloud-walk/tenis-06.webp'],
  3: ['assets/images/produtos/daily-ease/tenis-07.webp','assets/images/produtos/daily-ease/tenis-08.webp','assets/images/produtos/daily-ease/tenis-09.webp'],
  4: ['assets/images/produtos/move-air/tenis-10.webp','assets/images/produtos/move-air/tenis-11.webp','assets/images/produtos/move-air/tenis-12.webp'],
  5: ['assets/images/produtos/pace-pro/tenis-13.webp','assets/images/produtos/pace-pro/tenis-14.webp','assets/images/produtos/pace-pro/tenis-15.webp'],
  6: ['assets/images/produtos/terra-move/tenis-16.webp','assets/images/produtos/terra-move/tenis-17.webp','assets/images/produtos/terra-move/tenis-18.webp'],
  7: ['assets/images/produtos/trail-flex/tenis-19.webp','assets/images/produtos/trail-flex/tenis-20.webp','assets/images/produtos/trail-flex/tenis-21.webp'],
  8: ['assets/images/produtos/urban-flow/tenis-22.webp','assets/images/produtos/urban-flow/tenis-23.webp','assets/images/produtos/urban-flow/tenis-24.webp'],
};

const app = express();
app.disable('x-powered-by');
// Vercel termina TLS no proxy; o rate limit precisa enxergar o IP encaminhado.
app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));
app.use(express.json({ limit: '32kb', type: 'application/json' }));
app.use('/api/orders', rateLimit({ windowMs: 60_000, limit: 12, standardHeaders: true, legacyHeaders: false }));
app.use('/api/order-status', rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }));

const now = () => new Date().toISOString();
const money = (cents) => Number((cents / 100).toFixed(2));
const safeString = (value, max = 160) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const isUuid = (value) => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const requireServices = (res) => {
  if (!supabase) { res.status(503).json({ code: 'SUPABASE_NOT_CONFIGURED', error: 'Banco de dados indisponível. Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY na Vercel.' }); return false; }
  if (!MP_ACCESS_TOKEN || !baseUrlConfigured || (process.env.VERCEL === '1' && !MP_WEBHOOK_SECRET)) { res.status(503).json({ code: 'PAYMENT_NOT_CONFIGURED', error: 'Pagamento indisponível. Configure MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET e BASE_URL HTTPS nas variáveis da Vercel.' }); return false; }
  return true;
};

function validateCustomer(input) {
  const c = input && typeof input === 'object' ? input : {};
  const customer = {
    name: safeString(c.name, 120), email: safeString(c.email, 180).toLowerCase(),
    phone: String(c.phone || '').replace(/\D/g, '').slice(0, 11),
    cep: String(c.cep || '').replace(/\D/g, '').slice(0, 8),
    state: safeString(c.state, 2).toUpperCase(), address: safeString(c.address, 180),
    number: safeString(c.number, 30), complement: safeString(c.complement, 100),
    neighborhood: safeString(c.neighborhood, 100), city: safeString(c.city, 100),
  };
  const errors = [];
  if (customer.name.length < 3 || customer.name.split(/\s+/).length < 2) errors.push('Informe nome e sobrenome.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) errors.push('Informe um e-mail válido.');
  if (customer.phone.length < 10 || customer.phone.length > 11) errors.push('Informe um celular com DDD.');
  if (customer.cep.length !== 8) errors.push('Informe um CEP válido.');
  if (!STATES.has(customer.state)) errors.push('Selecione um estado válido.');
  if (!customer.address || !customer.number || !customer.neighborhood || !customer.city) errors.push('Preencha os dados obrigatórios de entrega.');
  return { customer, errors };
}

async function buildItems(input) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 20) throw new Error('Sua sacola está vazia ou contém itens inválidos.');
  const seen = new Set();
  const normalized = input.map((line) => {
    const id = Number(line?.id), qty = Number(line?.qty);
    const colorIndex = Number.isInteger(Number(line?.colorIndex)) ? Number(line.colorIndex) : 0;
    const size = Number(line?.size);
    const variant = `${id}:${colorIndex}:${size}`;
    if (!Number.isInteger(id) || !Number.isInteger(qty) || qty < 1 || qty > 10 || !Number.isInteger(size) || !SHOE_SIZES.has(size) || !Number.isInteger(colorIndex) || colorIndex < 0 || colorIndex > 2 || seen.has(variant)) throw new Error('Um dos produtos, cores, tamanhos ou quantidades é inválido. Atualize a sacola e tente novamente.');
    seen.add(variant);
    return { id, qty, colorIndex, size };
  });
  const ids = [...new Set(normalized.map((item) => item.id))];
  const { data, error } = await supabase.from('products').select('id,name,category,price_cents,stock,image_url,active').in('id', ids).eq('active', true);
  if (error) throw new Error('Não foi possível validar o catálogo no Supabase.');
  const catalog = new Map((data || []).map((p) => [Number(p.id), p]));
  return normalized.map((line) => {
    const product = catalog.get(line.id);
    if (!product) throw new Error('Um produto da sacola não está mais disponível. Atualize a página.');
    const price = Number(product.price_cents);
    if (!Number.isSafeInteger(price) || price < 0) throw new Error(`Preço inválido cadastrado para ${product.name}.`);
    if (Number(product.stock) < line.qty) throw new Error(`${product.name} não possui estoque suficiente para a quantidade solicitada.`);
    const image = PRODUCT_IMAGES[line.id]?.[line.colorIndex] || product.image_url || '';
    return { id: line.id, name: product.name, category: product.category || '', price, qty: line.qty, colorIndex: line.colorIndex, size: line.size, image, lineTotal: price * line.qty };
  });
}

const paymentTypes = {
  pix: ['credit_card', 'debit_card', 'ticket'],
  card: ['bank_transfer', 'ticket'],
  boleto: ['credit_card', 'debit_card', 'bank_transfer'],
};
function verifyWebhook(signature, requestId, dataId) {
  if (!MP_WEBHOOK_SECRET || !signature || !requestId || !dataId) return false;
  const fields = Object.fromEntries(signature.split(',').map((part) => part.trim().split('=').map((v) => v.trim())));
  if (!fields.ts || !fields.v1 || !/^[a-f0-9]{64}$/i.test(fields.v1)) return false;
  const manifest = `id:${String(dataId).toLowerCase()};request-id:${requestId};ts:${fields.ts};`;
  const expected = crypto.createHmac('sha256', MP_WEBHOOK_SECRET).update(manifest).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(fields.v1, 'hex'));
}
async function fetchMpOrder(mpOrderId) {
  const response = await fetch(`https://api.mercadopago.com/v1/orders/${encodeURIComponent(mpOrderId)}`, { headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN}`, Accept: 'application/json' } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) { const error = new Error(payload.message || 'Falha ao consultar o Mercado Pago.'); error.status = response.status; throw error; }
  return payload;
}
function normalizeStatus(order) {
  const payments = order?.transactions?.payments || [];
  if (order?.status === 'processed' || payments.some((p) => p.status === 'approved')) return 'approved';
  if (payments.some((p) => ['rejected','cancelled','canceled'].includes(String(p.status).toLowerCase()))) return 'rejected';
  if (['cancelled','canceled','expired'].includes(String(order?.status || '').toLowerCase())) return 'cancelled';
  return 'pending';
}
async function updateOrderStatus(id, remote) {
  const status = normalizeStatus(remote);
  const status_detail = safeString(remote.status_detail || remote.transactions?.payments?.[0]?.status_detail || '', 120);
  const { error } = await supabase.from('orders').update({ status, status_detail, payment_reference: String(remote.id || ''), updated_at: now() }).eq('id', id);
  if (error) throw error;
  return status;
}
async function releaseStock(orderId) {
  const { error } = await supabase.rpc('release_order_stock', { p_order_id: orderId });
  if (error) throw error;
}
async function findOrder(id) {
  const { data, error } = await supabase.from('orders').select('id,order_number,status,status_detail,subtotal_cents,discount_cents,coupon_code,shipping_cents,total_cents,mp_order_id,checkout_url,created_at,tracking_code,tracking_url,shipped_at,delivered_at,tracking_lat,tracking_lng,tracking_location,tracking_updated_at,tracking_simulation_enabled,tracking_simulation_started_at').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

// Aceita o UUID completo ou o código público de 8 caracteres exibido ao cliente.
async function resolveOrderIdentifier(identifier) {
  const value = String(identifier || '').trim();
  if (isUuid(value)) return value;
  if (!/^[a-f0-9]{8}$/i.test(value)) return null;
  const { data, error } = await supabase.rpc('lookup_order_id_by_short_code', {
    p_code: value.toUpperCase(),
  });
  if (error) throw error;
  return typeof data === 'string' && isUuid(data) ? data : null;
}


async function customerFromRequest(req, res) {
  const token = String(req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token || !supabase) { res.status(401).json({ error: 'Faça login para acessar sua conta.' }); return null; }
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user?.email) { res.status(401).json({ error: 'Sessão inválida. Entre novamente.' }); return null; }
  return { id: data.user.id, email: String(data.user.email).toLowerCase() };
}
app.get('/api/public-config', (_req, res) => {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return res.status(503).json({ error: 'Configure SUPABASE_ANON_KEY na Vercel para ativar a conta do cliente.' });
  res.set('Cache-Control', 'public, max-age=300').json({ supabaseUrl: SUPABASE_URL, supabaseAnonKey: SUPABASE_ANON_KEY });
});
app.get('/api/customer/me', async (req, res) => {
  const user = await customerFromRequest(req, res); if (!user) return;
  try {
    const [orders, addresses, favorites, points] = await Promise.all([
      supabase.from('orders').select('id,order_number,status,status_detail,items,total_cents,created_at,tracking_code,tracking_url,shipped_at,delivered_at').ilike('customer_email', user.email).is('deleted_at', null).order('created_at', { ascending: false }).limit(50),
      supabase.from('customer_addresses').select('id,label,recipient,cep,state,city,neighborhood,address,number,complement,is_default').eq('user_id', user.id).order('created_at', { ascending: false }),
      supabase.from('customer_favorites').select('product_id').eq('user_id', user.id),
      supabase.from('loyalty_ledger').select('points,description,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(30),
    ]);
    for (const result of [orders, addresses, favorites, points]) if (result.error) throw result.error;
    const totalPoints = (points.data || []).reduce((sum, item) => sum + Number(item.points || 0), 0);
    res.json({ email: user.email, orders: orders.data || [], addresses: addresses.data || [], favorites: (favorites.data || []).map(x => x.product_id), loyalty: { points: totalPoints, history: points.data || [] } });
  } catch (error) { console.error('Customer account:', error.message); res.status(500).json({ error: 'Não foi possível carregar sua conta.' }); }
});
app.post('/api/customer/addresses', async (req, res) => {
  const user = await customerFromRequest(req, res); if (!user) return;
  const a = req.body || {};
  const required = ['recipient','cep','state','city','neighborhood','address','number'];
  if (required.some(k => !safeString(a[k], 160))) return res.status(400).json({ error: 'Preencha os campos obrigatórios do endereço.' });
  try {
    const payload = { user_id: user.id, label: safeString(a.label, 40) || 'Casa', recipient: safeString(a.recipient,120), cep: safeString(a.cep,9), state: safeString(a.state,2).toUpperCase(), city: safeString(a.city,100), neighborhood: safeString(a.neighborhood,100), address: safeString(a.address,160), number: safeString(a.number,30), complement: safeString(a.complement,100), is_default: Boolean(a.is_default) };
    if (payload.is_default) await supabase.from('customer_addresses').update({ is_default: false }).eq('user_id', user.id);
    const { data, error } = await supabase.from('customer_addresses').insert(payload).select().single();
    if (error) throw error; res.status(201).json(data);
  } catch (error) { console.error('Customer address:', error.message); res.status(500).json({ error: 'Não foi possível salvar o endereço.' }); }
});
async function deleteCustomerAddress(req, res) {
  const user = await customerFromRequest(req, res); if (!user) return;
  // Aceita ID no corpo (rota exata da Vercel) e na URL (compatibilidade).
  const addressId = String(req.body?.id || req.params?.addressId || '');
  if (!/^[0-9a-f-]{36}$/i.test(addressId)) return res.status(400).json({ error: 'Endereço inválido.' });
  try {
    const { data, error } = await supabase.from('customer_addresses')
      .delete().eq('id', addressId).eq('user_id', user.id).select('id');
    if (error) throw error;
    if (!data?.length) return res.status(404).json({ error: 'Endereço não encontrado ou não pertence à sua conta.' });
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete customer address:', error.message);
    res.status(500).json({ error: 'Não foi possível excluir o endereço.' });
  }
}
app.delete('/api/customer/addresses', deleteCustomerAddress);
app.delete('/api/customer/addresses/:addressId', deleteCustomerAddress);

app.post('/api/customer/favorites', async (req, res) => {
  const user = await customerFromRequest(req, res); if (!user) return;
  const productId = Number(req.body?.productId);
  if (!Number.isInteger(productId) || productId < 1) return res.status(400).json({ error: 'Produto inválido.' });
  const { error } = await supabase.from('customer_favorites').upsert({ user_id: user.id, product_id: productId }, { onConflict: 'user_id,product_id' });
  if (error) return res.status(500).json({ error: 'Não foi possível salvar o favorito.' });
  res.json({ ok: true });
});
app.delete('/api/customer/favorites/:productId', async (req, res) => {
  const user = await customerFromRequest(req, res); if (!user) return;
  const productId = Number(req.params.productId);
  const { error } = await supabase.from('customer_favorites').delete().eq('user_id', user.id).eq('product_id', productId);
  if (error) return res.status(500).json({ error: 'Não foi possível remover o favorito.' });
  res.json({ ok: true });
});

app.get('/api/products', async (_req, res) => {
  if (!supabase) return res.status(503).json({ error: 'Catálogo temporariamente indisponível.' });
  const { data, error } = await supabase.from('products').select('id,name,category,price_cents,stock,image_url,active').eq('active', true).order('id');
  if (error) return res.status(503).json({ error: 'Não foi possível carregar o catálogo.' });
  return res.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300').json((data || []).map((p) => ({ id: Number(p.id), name: p.name, category: p.category, price: Number(p.price_cents) / 100, stock: Number(p.stock || 0), image: p.image_url || null })));
});

app.get('/api/health', async (_req, res) => {
  let databaseOk = false;
  if (supabase) {
    const { error } = await supabase.from('products').select('id', { head: true, count: 'exact' }).limit(1);
    databaseOk = !error;
  }
  res.status(databaseOk ? 200 : 503).json({ ok: databaseOk, databaseConfigured: supabaseConfigured, databaseOk, paymentConfigured: Boolean(MP_ACCESS_TOKEN && baseUrlConfigured && databaseOk && (process.env.VERCEL !== '1' || MP_WEBHOOK_SECRET)), webhookConfigured: Boolean(MP_WEBHOOK_SECRET), environment: process.env.NODE_ENV || 'development' });
});

app.post('/api/orders', async (req, res) => {
  if (!requireServices(res)) return;
  let reservedOrderId = null;
  let orderStage = 'validar dados';
  try {
    const { customer, errors } = validateCustomer(req.body?.customer);
    if (errors.length) return res.status(400).json({ error: errors.join(' ') });
    const paymentMethod = String(req.body?.paymentMethod || 'pix');
    if (!Object.hasOwn(paymentTypes, paymentMethod)) return res.status(400).json({ error: 'Selecione uma forma de pagamento válida.' });
    const requestId = req.get('Idempotency-Key') || req.body?.requestId;
    if (!isUuid(requestId)) return res.status(400).json({ error: 'Chave de tentativa inválida. Atualize a página e tente novamente.' });

    orderStage = 'consultar pedido existente no Supabase';
    const { data: existing, error: existingError } = await supabase.from('orders').select('id,status,checkout_url').eq('client_request_id', requestId).maybeSingle();
    if (existingError) throw existingError;
    if (existing?.checkout_url && existing.status !== 'error') return res.json({ orderId: existing.id, checkoutUrl: existing.checkout_url });
    if (existing?.status === 'creating') return res.status(409).json({ error: 'Este pedido já está sendo preparado. Aguarde alguns segundos.' });

    orderStage = 'validar produtos no Supabase';
    const items = await buildItems(req.body?.items);
    const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
    const couponCode = safeString(req.body?.couponCode, 32).toUpperCase();
    const coupon = couponCode ? COUPONS[couponCode] : null;
    if (couponCode && !coupon) return res.status(400).json({ error: 'Cupom inválido ou expirado.' });
    const discount = coupon?.type === 'percent' ? Math.round(subtotal * coupon.value / 100) : 0;
    const baseShipping = subtotal >= SHIPPING_FREE_FROM ? 0 : SHIPPING_FEE;
    const shipping = coupon?.type === 'shipping' ? 0 : baseShipping;
    const total = Math.max(0, subtotal - discount) + shipping;
    const id = crypto.randomUUID();
    const itemSnapshot = items.map(({ id: productId, name, category, price, qty, lineTotal, image, colorIndex, size }) => ({ id: productId, name, category, unitPriceCents: price, qty, lineTotalCents: lineTotal, image, colorIndex, size }));
    const timestamp = now();
    const orderPayload = {
      id, order_number: `PASSO-${Date.now().toString(36).toUpperCase()}-${id.slice(0, 6).toUpperCase()}`,
      client_request_id: requestId, customer, items: itemSnapshot,
      subtotal_cents: subtotal, discount_cents: discount, coupon_code: couponCode || null, shipping_cents: shipping, total_cents: total,
      status: 'creating', status_detail: null, payment_provider: 'mercado_pago',
      payment_method: paymentMethod, created_at: timestamp, updated_at: timestamp,
    };
    orderStage = 'salvar pedido no Supabase';
    const { error: insertError } = await supabase.from('orders').insert(orderPayload);
    if (insertError) {
      if (insertError.code === '23505') {
        const { data: duplicate } = await supabase.from('orders').select('id,status,checkout_url').eq('client_request_id', requestId).maybeSingle();
        if (duplicate?.checkout_url) return res.json({ orderId: duplicate.id, checkoutUrl: duplicate.checkout_url });
        return res.status(409).json({ error: 'O pedido já está sendo processado. Aguarde e tente novamente.' });
      }
      throw insertError;
    }
    // Reserva de estoque transacional no Postgres para evitar venda acima do saldo.
    orderStage = 'reservar estoque no Supabase';
    const { error: stockError } = await supabase.rpc('reserve_product_stock', { p_items: items.map((item) => ({ id: item.id, qty: item.qty })) });
    if (stockError) {
      await supabase.from('orders').update({ status: 'error', status_detail: 'Estoque insuficiente ou indisponível.', updated_at: now() }).eq('id', id);
      return res.status(409).json({ error: 'Um ou mais produtos ficaram sem estoque suficiente. Atualize a sacola e tente novamente.' });
    }
    reservedOrderId = id;

    const nameParts = customer.name.split(/\s+/);
    const firstName = nameParts.shift();
    const lastName = nameParts.join(' ') || firstName;
    // O Checkout Pro exige que a soma dos itens seja idêntica a total_amount.
    // Distribui o desconto em centavos entre os produtos e divide uma linha em
    // duas quando necessário, evitando divergência de arredondamento por quantidade.
    const discountShares = items.map((item) => {
      const exact = subtotal > 0 ? (discount * item.lineTotal) / subtotal : 0;
      return { cents: Math.floor(exact), remainder: exact - Math.floor(exact) };
    });
    let centsLeft = discount - discountShares.reduce((sum, share) => sum + share.cents, 0);
    discountShares.map((share, index) => ({ ...share, index }))
      .sort((a, b) => b.remainder - a.remainder)
      .slice(0, centsLeft)
      .forEach(({ index }) => { discountShares[index].cents += 1; });

    const payloadItems = [];
    items.forEach((item, index) => {
      const lineTotalAfterDiscount = item.lineTotal - discountShares[index].cents;
      const baseUnitPrice = Math.floor(lineTotalAfterDiscount / item.qty);
      const higherPriceQty = lineTotalAfterDiscount - (baseUnitPrice * item.qty);
      const common = {
        external_code: `PASSO-${item.id}-${item.colorIndex}-${item.size}`,
        title: `${item.name} — Tamanho ${item.size}`,
        description: `Tênis Passo — ${item.category} — tamanho ${item.size} — cor ${item.colorIndex + 1}`,
        picture_url: BASE_URL.startsWith('https://') ? new URL(item.image, `${BASE_URL}/`).href : undefined,
      };
      if (item.qty - higherPriceQty > 0) payloadItems.push({ ...common, quantity: item.qty - higherPriceQty, unit_price: money(baseUnitPrice).toFixed(2) });
      if (higherPriceQty > 0) payloadItems.push({ ...common, quantity: higherPriceQty, unit_price: money(baseUnitPrice + 1).toFixed(2) });
    });
    if (shipping > 0) payloadItems.push({ external_code: 'PASSO-FRETE', title: 'Frete', description: 'Entrega do pedido Passo', quantity: 1, unit_price: money(shipping).toFixed(2) });
    const phoneDigits = customer.phone;
    const mpPayload = {
      type: 'online', total_amount: money(total).toFixed(2), external_reference: id,
      processing_mode: 'manual', capture_mode: 'automatic_async', expiration_time: 'P1D',
      payer: { email: customer.email, first_name: firstName, last_name: lastName,
        phone: { area_code: phoneDigits.slice(0, 2), number: phoneDigits.slice(2) },
        address: { zip_code: customer.cep, street_name: customer.address, street_number: customer.number, neighborhood: customer.neighborhood, city: customer.city, state: customer.state } },
      config: { online: {
        success_url: `${BASE_URL}/pedido-status.html?order=${encodeURIComponent(id)}&result=success`,
        failure_url: `${BASE_URL}/pedido-status.html?order=${encodeURIComponent(id)}&result=failure`,
        pending_url: `${BASE_URL}/pedido-status.html?order=${encodeURIComponent(id)}&result=pending`,
        callback_url: `${BASE_URL}/api/webhooks/mercadopago`, auto_return: 'approved' },
        payment_method: { not_allowed_types: paymentTypes[paymentMethod] } },
      items: payloadItems,
    };
    orderStage = 'enviar pedido ao Mercado Pago';
    const mpResponse = await fetch('https://api.mercadopago.com/v1/orders', { method: 'POST', headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN}`, 'Content-Type': 'application/json', Accept: 'application/json', 'X-Idempotency-Key': id }, body: JSON.stringify(mpPayload) });
    const mpData = await mpResponse.json().catch(() => ({}));
    if (!mpResponse.ok || !mpData.checkout_url || !mpData.id) {
      await supabase.from('orders').update({ status: 'error', status_detail: safeString(mpData.message || mpData.cause?.[0]?.description || 'Falha ao criar checkout no Mercado Pago', 200), updated_at: now() }).eq('id', id);
      await releaseStock(id);
      const providerDetails = [mpData.message, ...(Array.isArray(mpData.cause) ? mpData.cause.map((cause) => cause?.description || cause?.code) : [])]
        .filter((value) => typeof value === 'string' && value.trim())
        .map((value) => safeString(value, 180));
      console.error('Mercado Pago order creation failed:', mpResponse.status, JSON.stringify({ error: mpData.error, message: mpData.message, cause: mpData.cause }).slice(0, 1200));
      return res.status(502).json({
        code: 'MERCADOPAGO_ORDER_FAILED',
        error: providerDetails.length
          ? `O Mercado Pago recusou a criação do pagamento: ${[...new Set(providerDetails)].join(' — ')}`
          : 'Não foi possível iniciar o pagamento. Confira o Access Token e as configurações da aplicação no Mercado Pago.',
      });
    }
    orderStage = 'salvar retorno do Mercado Pago no Supabase';
    const { error: updateError } = await supabase.from('orders').update({ mp_order_id: String(mpData.id), payment_reference: String(mpData.id), checkout_url: String(mpData.checkout_url), status: normalizeStatus(mpData), status_detail: safeString(mpData.status_detail || '', 120), updated_at: now() }).eq('id', id);
    if (updateError) throw updateError;
    return res.status(201).json({ orderId: id, checkoutUrl: mpData.checkout_url });
  } catch (error) {
    console.error('Order creation error at stage:', orderStage, error.message, error.stack || '');
    if (reservedOrderId) {
      try { await releaseStock(reservedOrderId); } catch (releaseError) { console.error('Stock release error:', releaseError.message); }
      await supabase.from('orders').update({ status: 'error', status_detail: 'Falha ao preparar o pagamento.', updated_at: now() }).eq('id', reservedOrderId);
    }
    const message = String(error?.message || '');
    const schemaOutdated = error?.code === '42703' || error?.code === 'PGRST204' || /column .* does not exist|could not find the .* column/i.test(message);
    const missingStockRpc = error?.code === 'PGRST202' || /function .*reserve_product_stock.* does not exist|could not find the function.*reserve_product_stock/i.test(message);
    const statusCode = error.status || (error.code ? 500 : 400);
    const publicMessage = schemaOutdated
      ? 'O banco está com a estrutura antiga. Execute o arquivo supabase/ajustes-loja-2026.sql no SQL Editor do Supabase e tente novamente.'
      : missingStockRpc
        ? 'A função de estoque não está instalada. Execute o arquivo supabase/vercel-production.sql no SQL Editor do Supabase.'
        : error.status
          ? 'O serviço de pagamento está indisponível no momento. Tente novamente em instantes.'
          : error.code
            ? 'Não foi possível registrar o pedido no banco de dados. Verifique as migrações do Supabase.'
            : error.message || 'Não foi possível criar o pedido.';
    return res.status(statusCode).json({ error: publicMessage });
  }
});

app.get('/api/order-status/:id', async (req, res) => {
  res.set('Cache-Control', 'no-store, max-age=0');
  if (!supabase) return res.status(503).json({ error: 'Banco de dados não configurado.' });
  const identifier = String(req.params.id || '').trim();
  if (!isUuid(identifier) && !/^[a-f0-9]{8}$/i.test(identifier)) {
    return res.status(400).json({ error: 'Informe o código de 8 caracteres ou o UUID completo do pedido.' });
  }
  try {
    const orderId = await resolveOrderIdentifier(identifier);
    if (!orderId) return res.status(404).json({ error: 'Pedido não encontrado. Confira o código informado.' });
    let row = await findOrder(orderId);
    if (!row) return res.status(404).json({ error: 'Pedido não encontrado.' });
    if (row.mp_order_id && MP_ACCESS_TOKEN && ['pending','creating'].includes(row.status)) {
      try { const status = await updateOrderStatus(row.id, await fetchMpOrder(row.mp_order_id)); if (['rejected','cancelled'].includes(status)) await releaseStock(row.id); row = await findOrder(row.id); }
      catch (error) { console.warn('Order status refresh:', error.message); }
    }
    const expressActive = Boolean(row.tracking_simulation_enabled) && !['cancelled','rejected'].includes(String(row.status || '').toLowerCase());
    const expressStartedAt = row.tracking_simulation_started_at || row.shipped_at || null;
    const expressElapsedMs = expressStartedAt ? Math.max(0, Date.now() - new Date(expressStartedAt).getTime()) : 0;
    const expressProgress = row.status === 'delivered' ? 100 : Math.min(94, Math.round((expressElapsedMs / (18 * 60 * 1000)) * 94));
    const passoExpress = expressActive ? {
      active: true,
      carrier: 'PASSO EXPRESS',
      mode: 'simulation',
      startedAt: expressStartedAt,
      progress: expressProgress,
      etaMinutes: row.status === 'delivered' ? 0 : Math.max(0, Math.ceil((18 * 60 * 1000 - expressElapsedMs) / 60000)),
      statusLabel: row.status === 'delivered' ? 'Entrega concluída' : expressProgress >= 85 ? 'Entregador chegando' : expressProgress >= 35 ? 'Em rota de entrega' : 'Saiu para entrega'
    } : { active: false, carrier: 'PASSO EXPRESS', mode: 'simulation', startedAt: null, progress: 0, etaMinutes: null, statusLabel: 'Rastreamento ainda não iniciado' };
    return res.json({ orderId: row.id, status: row.status, statusDetail: row.status_detail, subtotal: Number(row.subtotal_cents) / 100, discount: Number(row.discount_cents || 0) / 100, couponCode: row.coupon_code || null, shipping: Number(row.shipping_cents) / 100, total: Number(row.total_cents) / 100, createdAt: row.created_at, trackingCode: row.tracking_code || null, trackingUrl: row.tracking_url || null, shippedAt: row.shipped_at || null, deliveredAt: row.delivered_at || null, trackingPosition: row.tracking_lat != null && row.tracking_lng != null && Number.isFinite(Number(row.tracking_lat)) && Number.isFinite(Number(row.tracking_lng)) ? { lat: Number(row.tracking_lat), lng: Number(row.tracking_lng), label: row.tracking_location || 'Última localização informada', updatedAt: row.tracking_updated_at || null } : null, passoExpress });
  } catch (error) {
    console.error('Order status error:', { message: error?.message, code: error?.code, details: error?.details, hint: error?.hint });
    const message = String(error?.message || '');
    const missingLookupFunction = error?.code === 'PGRST202' || /lookup_order_id_by_short_code.*(not find|does not exist)|could not find the function/i.test(message);
    const schemaIssue = error?.code === '42703' || error?.code === 'PGRST204' || /column .* does not exist|could not find the .* column/i.test(message);
    if (missingLookupFunction) {
      return res.status(503).json({ error: 'A consulta por código curto ainda não foi ativada no banco. Execute supabase/order-tracking-short-code.sql no SQL Editor do Supabase e tente novamente.' });
    }
    if (schemaIssue) {
      return res.status(503).json({ error: 'A estrutura do banco está desatualizada. Execute supabase/vercel-production.sql e supabase/ajustes-loja-2026.sql no SQL Editor do Supabase.' });
    }
    return res.status(500).json({ error: 'Não foi possível consultar o pedido agora. Verifique os logs da função /api/order-status na Vercel.' });
  }
});

app.post('/api/webhooks/mercadopago', async (req, res) => {
  if (!supabase || !MP_ACCESS_TOKEN || !MP_WEBHOOK_SECRET) return res.status(503).send('Webhook not configured');
  const dataId = String(req.query['data.id'] || req.query.id || req.body?.data?.id || '');
  if (!verifyWebhook(req.get('x-signature'), req.get('x-request-id'), dataId)) return res.status(401).send('Invalid signature');
  try {
    const remote = await fetchMpOrder(dataId);
    const orderId = String(remote.external_reference || '');
    if (isUuid(orderId)) {
      const { data: row, error } = await supabase.from('orders').select('id,mp_order_id').eq('id', orderId).maybeSingle();
      if (error) throw error;
      if (row && (!row.mp_order_id || row.mp_order_id === String(remote.id))) {
        const status = await updateOrderStatus(row.id, remote);
        if (status === 'approved') {
          const { data: order } = await supabase.from('orders').select('id,customer_email,total_cents').eq('id', row.id).maybeSingle();
          if (order?.customer_email) {
            const { data: account } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
            const matched = (account?.users || []).find(u => String(u.email || '').toLowerCase() === String(order.customer_email).toLowerCase());
            if (matched) {
              const points = Math.floor(Number(order.total_cents || 0) / 100);
              if (points > 0) await supabase.from('loyalty_ledger').upsert({ user_id: matched.id, order_id: order.id, points, description: `Compra ${order.id.slice(0,8).toUpperCase()}` }, { onConflict: 'order_id' });
            }
          }
        }
        if (['rejected', 'cancelled'].includes(status)) await releaseStock(row.id);
      }
    }
    return res.sendStatus(200);
  } catch (error) { console.error('Mercado Pago webhook error:', error.message); return res.sendStatus(500); }
});

// Front-end estático no desenvolvimento local; na Vercel, os arquivos são servidos pela CDN.
if (process.env.VERCEL !== '1') {
  app.use(express.static(SITE_ROOT, { extensions: ['html'], maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));
  app.use((req, res) => req.path.startsWith('/api/') ? res.status(404).json({ error: 'Endpoint não encontrado.' }) : res.status(404).send('Página não encontrada.'));
}

export default app;
if (process.env.VERCEL !== '1' && process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => console.log(`PASSO LABS API running at ${BASE_URL}`));
}
