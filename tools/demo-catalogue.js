/**
 * Fills a local store with sample products and photos, so the shop can be seen with a full catalogue.
 * Usage: ADMIN_EMAIL=... ADMIN_PASSWORD=... node tools/demo-catalogue.js
 *
 * Names, descriptions and photos come from dummyjson.com, a free service of placeholder shop data for development.
 * They show real brands, so use them for trying out the store only and never publish them in a live shop.
 * Photos are uploaded to the store once; demo-photos.json remembers them, so running this again does not add copies.
 */
const fs = require('fs');
const path = require('path');

const api = process.env.API_URL || 'http://127.0.0.1:5000/api';
if (!/^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(api)) throw new Error('This script only runs against a store on this computer.');
const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
const SOURCE = 'https://dummyjson.com/products?limit=0';
const PHOTO_LIST = path.join(__dirname, 'demo-photos.json');
const RUPEES = 60; // Turns the source's prices into believable rupee prices.

// Category: ids at the source. The first product is featured and lends its photo to the category.
const CATALOGUE = {
  Clothing: [86, 162, 85, 166, 83, 165, 87, 164, 177, 180, 163, 181, 84],
  Electronics: [101, 78, 159, 100, 79, 106, 103, 80, 160, 99, 82, 161, 107, 81, 110, 109, 105],
  'Mobile Phones': [123, 133, 129, 126, 136, 128, 130, 124, 134, 127, 135, 132],
  'Shoes and Bags': [88, 173, 91, 172, 90, 189, 175, 176, 187, 174, 186, 188],
  'Home and Kitchen': [51, 47, 71, 66, 45, 52, 61, 65, 46, 68, 73, 53, 60, 75, 43],
  Furniture: [12, 14, 11, 13],
  Beauty: [4, 2, 120, 119, 1, 3, 5, 118, 6, 8, 10, 7],
  'Sports and Fitness': [143, 147, 144, 152, 140, 142, 153, 145, 151, 146],
  'Watches and Sunglasses': [155, 93, 154, 193, 156, 94, 194, 158, 157, 190],
  Groceries: [40, 27, 16, 34, 29, 30, 31, 20, 38, 37],
};
const PARENTS = { 'Mobile Phones': 'Electronics' };
const TAX = { Clothing: 5, Groceries: 5 };
const SIZES = { 'mens-shirts': ['M', 'L', 'XL'], tops: ['S', 'M', 'L'], 'womens-dresses': ['S', 'M', 'L'], 'mens-shoes': ['7', '8', '9', '10'], 'womens-shoes': ['4', '5', '6', '7'] };

const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

(async () => {
  if (!email || !password) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD first.');
  let token = '';
  const call = async (method, url, body) => {
    const form = body instanceof FormData;
    const res = await fetch(api + url, { method, headers: { ...(!form && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) }, body: form ? body : body && JSON.stringify(body) });
    if (res.status === 429) { console.log('The store limits requests per minute. Waiting...'); await wait(20000); return call(method, url, body); }
    const json = await res.json();
    if (!res.ok) throw new Error(`${method} ${url}: ${JSON.stringify(json.error)}`);
    return json.data;
  };
  token = (await call('POST', '/auth/login', { email, password })).accessToken;
  const source = new Map((await (await fetch(SOURCE)).json()).products.map((p) => [p.id, p]));

  const saved = fs.existsSync(PHOTO_LIST) ? JSON.parse(fs.readFileSync(PHOTO_LIST, 'utf8')) : {};
  const site = new URL(api).origin;
  /** Returns the store's own address for each photo, uploading those it does not have yet. */
  const photos = async (urls) => {
    const missing = [];
    for (const url of urls) if (!saved[url] || !(await fetch(site + saved[url], { method: 'HEAD' })).ok) missing.push(url);
    if (missing.length) {
      const form = new FormData();
      for (const url of missing) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`${url}: ${res.status}`);
        form.append('images', await res.blob(), path.basename(url));
      }
      (await call('POST', '/uploads', form)).urls.forEach((local, i) => { saved[missing[i]] = local; });
      fs.writeFileSync(PHOTO_LIST, JSON.stringify(saved, null, 1));
    }
    return urls.map((url) => saved[url]);
  };

  const categories = new Map();
  const remember = (list) => list.forEach((c) => { categories.set(c.name, c); remember(c.children || []); });
  remember(await call('GET', '/categories'));
  const brands = new Map((await call('GET', '/brands?limit=100')).map((b) => [b.name, b._id]));
  const skus = new Set();
  for (let page = 1, list; page === 1 || list.length === 100; page += 1) { list = await call('GET', `/products?limit=100&page=${page}`); list.forEach((p) => skus.add(p.sku)); }

  let added = 0;
  for (const [order, [name, ids]] of Object.entries(CATALOGUE).entries()) {
    const [imageUrl] = await photos([source.get(ids[0]).images[0]]);
    if (!categories.has(name)) categories.set(name, await call('POST', '/categories', { name, imageUrl, sortOrder: order + 1, ...(PARENTS[name] && { parent: categories.get(PARENTS[name])._id }) }));
    else if (!categories.get(name).imageUrl) await call('PATCH', `/categories/${categories.get(name)._id}`, { imageUrl, sortOrder: order + 1 });
    for (const id of [...ids].reverse()) {
      const p = source.get(id);
      const sku = `SAMPLE-${id}`;
      if (!p || skus.has(sku)) continue;
      if (p.brand && !brands.has(p.brand)) brands.set(p.brand, (await call('POST', '/brands', { name: p.brand }))._id);
      const price = Math.max(29, Math.round((p.price * RUPEES) / 10) * 10 - 1);
      const before = Math.round(price / (1 - p.discountPercentage / 100) / 10) * 10 - 1;
      const images = await photos(p.images.slice(0, 4));
      const product = await call('POST', '/products', {
        name: p.title, sku, category: categories.get(name)._id, ...(p.brand && { brand: brands.get(p.brand) }), price, ...(before > price && { compareAtPrice: before }), taxRate: TAX[name] || 18,
        images: images.map((url, i) => ({ url, alt: p.title, isPrimary: i === 0 })), attributes: [{ name: 'Type', value: capital(p.tags[p.tags.length - 1]) }], keywords: p.tags,
        shortDescription: `${p.description.split(/\.\s/)[0].replace(/\.$/, '')}.`, description: p.description, isFeatured: id === ids[0], status: 'active',
      });
      const receive = (variant) => call('POST', '/stock-movements', { product: product._id, variant, type: 'receipt', quantity: p.stock || 25, reason: 'Sample stock' });
      if (SIZES[p.category]) for (const value of SIZES[p.category]) await receive((await call('POST', `/products/${product._id}/variants`, { sku: `${sku}-${value}`, attributes: [{ name: 'Size', value }] }))._id);
      else await receive(null);
      added += 1;
    }
  }
  // The two samples the API starts with have no photos, so they are hidden once these are in place.
  for (const starter of await call('GET', '/products?limit=100&q=Acme')) if (['PHONE-1', 'TSHIRT'].includes(starter.sku) && !starter.images.length) await call('DELETE', `/products/${starter._id}`);
  console.log(`${added} sample products added.`);
})().catch((e) => { console.error(e.message); process.exit(1); });
