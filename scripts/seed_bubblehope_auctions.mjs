/**
 * Add the top in-stock Bubble Hope drinks and desserts to live Rabihani auctions
 * under partner company Bubblehope (id 1), category شركاتنا.
 *
 * Prices, stock, and photos are read from the public Bubble Hope branch menu
 * (default branch: Hadayek Al-Ahram). Re-running skips names that already exist.
 *
 *   node scripts/seed_bubblehope_auctions.mjs
 *
 * If the admin API starts requiring a bearer token, pass it as RABIHANI_TOKEN.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BH = "https://alhendalcompany-001-site1.stempurl.com";
const RAB = "http://alhendalcompany-001-site7.stempurl.com/api";
const BRANCH_ID = 2;
const COMPANY_ID = 1;
const COUNTRY_ID = 3;
const PARTNER_CATEGORY_NAME = "شركاتنا";
const OUT = join(dirname(fileURLToPath(import.meta.url)), "seed_bubblehope_auctions_result.json");

/**
 * Signature boba, trending blends, and hero desserts.
 * Ids are Bubble Hope product ids. brown sugar latte boba (id 91, 137 LE) is
 * in stock but omitted: it repeats the brown-sugar story already covered by
 * Tiger brown with Crème Brûlée and Matcha Brown sugar latte boba, and the
 * cap is 10. The Matcha Classic duplicate (id 219) is also omitted.
 * Iced Mocha is intentionally absent.
 */
const PICKS = [
  { bubbleId: 8, durationDays: 7 },
  { bubbleId: 1, durationDays: 6 },
  { bubbleId: 92, durationDays: 6 },
  { bubbleId: 7, durationDays: 5 },
  { bubbleId: 9, durationDays: 5 },
  { bubbleId: 108, durationDays: 5 },
  { bubbleId: 226, durationDays: 4 },
  { bubbleId: 221, durationDays: 4 },
  { bubbleId: 218, durationDays: 4 },
  { bubbleId: 157, durationDays: 3 },
];

const token = process.env.RABIHANI_TOKEN || "";

function log(msg) {
  process.stdout.write(`${msg}\n`);
}

function norm(name) {
  return String(name || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function targetPoints(price) {
  return Math.round(price * 1.3);
}

function startPoints(price) {
  return Math.min(35, Math.max(15, Math.round(price * 0.2)));
}

async function getJson(url, init = {}) {
  const headers = { Accept: "application/json", ...(init.headers || {}) };
  if (token && url.startsWith(RAB)) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, { ...init, headers, signal: AbortSignal.timeout(120000) });
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: res.status, ok: res.ok, body, text };
}

function unwrapList(body) {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.data)) return body.data;
  if (Array.isArray(body?.result)) return body.result;
  return [];
}

function pad(value, width) {
  const text = String(value ?? "");
  return text.length >= width ? text : text + " ".repeat(width - text.length);
}

function printTable(rows) {
  const headers = ["name", "officialPrice", "targetPoints", "startPoints", "duration", "imageUrl"];
  const lines = rows.map((row) => [
    row.name,
    `${row.officialPrice} EGP`,
    String(row.targetPoints),
    String(row.startPoints),
    `${row.durationDays}d`,
    row.imageUrl,
  ]);
  const widths = headers.map((header, i) =>
    Math.max(header.length, ...lines.map((line) => line[i].length))
  );
  const fmt = (cols) => cols.map((col, i) => pad(col, widths[i])).join("  ");
  log(fmt(headers));
  log(widths.map((w) => "-".repeat(w)).join("  "));
  for (const line of lines) log(fmt(line));
}

async function downloadImage(url) {
  let fetchUrl = url;
  if (url.includes("res.cloudinary.com") && url.includes("/upload/")) {
    // Same official asset, delivered as a web JPEG so the 8MB Spanish Latte PNG uploads cleanly.
    fetchUrl = url.replace("/upload/", "/upload/f_jpg,q_auto:good,w_1200/");
  }
  const res = await fetch(fetchUrl, { signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error(`image ${res.status} ${url}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length < 5000) throw new Error(`image too small (${bytes.length}) ${url}`);
  const type = (res.headers.get("content-type") || "image/jpeg").split(";")[0];
  const ext = type.includes("png") ? "png" : "jpg";
  return { bytes, type: type.startsWith("image/") ? type : "image/jpeg", filename: `product.${ext}` };
}

async function createProduct(item) {
  const image = await downloadImage(item.imageUrl);
  const form = new FormData();
  // Iced Mocha (product 68) is stored as categoryId 25 / شركاتنا and has no companyId
  // on the product record. CompanyId is still sent so the create DTO binds the same
  // partner id the auction uses. Country stays unset, matching product 68 (countryId null).
  form.append("Name", item.name);
  form.append("Price", String(item.officialPrice));
  form.append("Quantity", "30");
  form.append("CategoryId", String(item.categoryId));
  form.append("CompanyId", String(COMPANY_ID));
  form.append("Description", item.description);
  form.append("CountryCode", "EG");
  form.append("Image", new Blob([image.bytes], { type: image.type }), image.filename);

  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${RAB}/Products`, {
    method: "POST",
    headers,
    body: form,
    signal: AbortSignal.timeout(120000),
  });
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (res.status === 401 || res.status === 403) {
    const error = new Error(`AUTH ${res.status}`);
    error.auth = true;
    error.detail = text.slice(0, 400);
    throw error;
  }
  if (!res.ok) throw new Error(`product ${res.status} ${(text || "").slice(0, 400)}`);
  const created = body?.data || body;
  const id = created?.id;
  if (!id) throw new Error(`product response missing id ${(text || "").slice(0, 400)}`);
  if (created.categoryId != null && Number(created.categoryId) !== 25) {
    throw new Error(`Product ${id} saved with categoryId ${created.categoryId}, expected 25`);
  }
  return created;
}

async function createAuction(item, productId) {
  const now = new Date();
  const start = new Date(now.getTime() - 30 * 1000);
  const end = new Date(now.getTime() + item.durationDays * 24 * 60 * 60 * 1000);
  // Same link fields as Iced Mocha auction 145: companyId 1, countryId 3, isCancelled false.
  const payload = {
    roomName: item.name,
    productId,
    startPoints: item.startPoints,
    startTime: start.toISOString(),
    endTime: end.toISOString(),
    limited: item.targetPoints,
    countryId: COUNTRY_ID,
    companyId: COMPANY_ID,
    isCancelled: false,
  };
  const res = await getJson(`${RAB}/AuctionRooms`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (res.status === 401 || res.status === 403) {
    const error = new Error(`AUTH ${res.status}`);
    error.auth = true;
    error.detail = String(res.text || "").slice(0, 400);
    throw error;
  }
  if (!res.ok) throw new Error(`auction ${res.status} ${String(res.text || "").slice(0, 400)}`);
  const created = res.body?.data || res.body;
  if (created?.companyId != null && Number(created.companyId) !== COMPANY_ID) {
    throw new Error(`Auction ${created.id} saved with companyId ${created.companyId}, expected ${COMPANY_ID}`);
  }
  if (created?.countryId != null && Number(created.countryId) !== COUNTRY_ID) {
    throw new Error(`Auction ${created.id} saved with countryId ${created.countryId}, expected ${COUNTRY_ID}`);
  }
  if (created?.isCancelled === true) {
    throw new Error(`Auction ${created.id} was saved cancelled`);
  }
  return created;
}

function auctionState(auction, now) {
  // Same rules as CompanyProfileComponent.auctionState on /comp/1.
  if (auction?.isCancelled) return "muted";
  if (auction?.winner) return "won";
  const start = new Date(auction.startTime).getTime();
  const end = new Date(auction.endTime).getTime();
  if (now < start) return "soon";
  if (now >= start && now < end && auction.status !== 2) return "live";
  return "ended";
}

function linkedToCompany(auction, company) {
  const ownIds = new Set((company?.auctions || []).map((row) => String(row.id)));
  return String(auction.companyId) === String(company.id) || ownIds.has(String(auction.id));
}

function printCompanyLinkReport({ company, auctions, products, created }) {
  const now = Date.now();
  const ownIds = new Set((company?.auctions || []).map((row) => String(row.id)));
  const entered = auctions.filter((auction) => linkedToCompany(auction, company));
  const live = entered.filter((auction) => auctionState(auction, now) === "live");
  const linkedProductIds = new Set(
    entered.map((auction) => auction.product?.id).filter((id) => id != null).map(String)
  );

  log("");
  log("/comp/1 source: GET /api/Companies/1 + GET /api/AuctionRooms + GET /api/Products");
  log(`Products linked to Bubblehope (id ${COMPANY_ID}): ${linkedProductIds.size}`);
  log(`Live auctions linked to Bubblehope (id ${COMPANY_ID}): ${live.length}`);
  log("Newly created:");
  if (!created.length) log("  (none this run)");

  const problems = [];
  for (const row of created) {
    const auction = auctions.find((item) => String(item.id) === String(row.auctionId));
    const product = products.find((item) => String(item.id) === String(row.productId));
    const onCompanyList = auction ? ownIds.has(String(auction.id)) : false;
    const companyOk = Number(auction?.companyId) === COMPANY_ID;
    const countryOk = Number(auction?.countryId) === COUNTRY_ID;
    const notCancelled = auction?.isCancelled === false;
    const categoryOk = Number(product?.categoryId) === 25
      && norm(product?.categoryName) === norm(PARTNER_CATEGORY_NAME)
      && Number(auction?.product?.categoryId) === 25;
    const liveOk = auction ? auctionState(auction, now) === "live" : false;
    const visibleOnCompany = auction ? linkedToCompany(auction, company) : false;
    const ok = companyOk && countryOk && notCancelled && categoryOk && liveOk && visibleOnCompany && onCompanyList;
    const name = String(product?.name || row.name || "").trim();
    log(
      `${ok ? "OK" : "MISMATCH"}  ${name}  product=${row.productId}  auction=${row.auctionId}` +
      `  companyId=${auction?.companyId ?? "missing"}  categoryId=${product?.categoryId ?? "missing"}` +
      `  countryId=${auction?.countryId ?? "missing"}  live=${liveOk ? "yes" : "no"}` +
      `  onCompanyList=${onCompanyList ? "yes" : "no"}`
    );
    if (!ok) problems.push(name || String(row.auctionId));
  }
  return { linkedProductIds, live, problems };
}

async function main() {
  const [menuRes, productsRes, auctionsRes, categoriesRes, companyRes] = await Promise.all([
    getJson(`${BH}/api/Stock/GetProducts?branchId=${BRANCH_ID}`),
    getJson(`${RAB}/Products`),
    getJson(`${RAB}/AuctionRooms`),
    getJson(`${RAB}/Categories`),
    getJson(`${RAB}/Companies/${COMPANY_ID}`),
  ]);

  if (!menuRes.ok) throw new Error(`Bubble Hope menu ${menuRes.status}`);
  for (const [label, res] of [
    ["Products", productsRes],
    ["AuctionRooms", auctionsRes],
    ["Categories", categoriesRes],
    ["Company", companyRes],
  ]) {
    if (res.status === 401 || res.status === 403) {
      log(`Rabihani ${label} returned ${res.status}. The admin API is blocking this call.`);
      log("Pass the admin Bearer token as the RABIHANI_TOKEN environment variable.");
      log("This dashboard login only stores localStorage key `isLoggedIn` (value `true`).");
      log("If a token exists, copy it from DevTools → Network → any /api request → Authorization header.");
      process.exit(2);
    }
    if (!res.ok) throw new Error(`${label} ${res.status}`);
  }

  const company = companyRes.body?.data || companyRes.body;
  if (company?.id !== COMPANY_ID || norm(company?.name) !== "bubblehope") {
    throw new Error(`Company ${COMPANY_ID} is not Bubblehope (got ${company?.id} ${company?.name})`);
  }

  const category = unwrapList(categoriesRes.body).find((cat) => norm(cat.name) === norm(PARTNER_CATEGORY_NAME));
  if (!category) throw new Error(`Category ${PARTNER_CATEGORY_NAME} was not found`);
  if (Number(category.id) !== 25) {
    throw new Error(`Category ${PARTNER_CATEGORY_NAME} id is ${category.id}, expected 25 to match Iced Mocha`);
  }

  const menu = unwrapList(menuRes.body);
  const byId = new Map(menu.map((item) => [item.id, item]));
  const existingProducts = unwrapList(productsRes.body);
  const existingAuctions = unwrapList(auctionsRes.body);
  const productByName = new Map(existingProducts.map((product) => [norm(product.name), product]));

  const selected = [];
  const skipped = [];
  for (const pick of PICKS) {
    const source = byId.get(pick.bubbleId);
    if (!source) {
      skipped.push({ bubbleId: pick.bubbleId, reason: "missing from branch menu" });
      continue;
    }
    const name = String(source.name || "").replace(/\s+/g, " ").trim();
    const price = Number(source.newPrice ?? source.price ?? 0);
    const stock = Number(source.stock ?? 0);
    if (!name || /iced mocha/i.test(name)) {
      skipped.push({ bubbleId: pick.bubbleId, name, reason: "excluded name" });
      continue;
    }
    if (!(stock > 0) || !(price > 0)) {
      skipped.push({ bubbleId: pick.bubbleId, name, price, stock, reason: "out of stock or 0 LE" });
      continue;
    }
    selected.push({
      bubbleId: source.id,
      name,
      officialPrice: price,
      targetPoints: targetPoints(price),
      startPoints: startPoints(price),
      durationDays: pick.durationDays,
      imageUrl: source.imagePath,
      description: String(source.ingredients || name).replace(/\s+/g, " ").trim(),
      categoryId: category.id,
      categoryName: category.name,
      stock,
    });
  }

  if (selected.length < 8 || selected.length > 10) {
    throw new Error(`Expected 8–10 in-stock products, got ${selected.length}`);
  }

  log(`Bubble Hope branch ${BRANCH_ID} (Hadayek Al-Ahram). Company Bubblehope id ${COMPANY_ID}. Category ${category.name} id ${category.id}.`);
  log("Product fields: CategoryId=25, CompanyId=1 (Iced Mocha product 68 stores categoryId 25 and no companyId).");
  log("Auction fields: companyId=1, countryId=3, isCancelled=false, productId of that product (Iced Mocha auction 145).");
  log("");
  printTable(selected);
  log("");
  if (skipped.length) log(`Skipped: ${JSON.stringify(skipped)}`);

  const created = [];
  const reused = [];
  const errors = [];

  for (const item of selected) {
    try {
      let product = productByName.get(norm(item.name));
      if (product) {
        reused.push({ productId: product.id, name: product.name, reason: "product already exists" });
      } else {
        product = await createProduct(item);
        productByName.set(norm(item.name), product);
        log(`PRODUCT ${product.id} ${item.name} @ ${item.officialPrice} EGP`);
      }

      const already = existingAuctions.find((auction) => {
        const auctionName = norm(auction.name || auction.roomName);
        const productName = norm(auction.product?.name);
        const sameName = auctionName === norm(item.name) || productName === norm(item.name);
        return sameName && Number(auction.companyId) === COMPANY_ID;
      });
      if (already) {
        reused.push({ auctionId: already.id, name: item.name, reason: "auction already exists" });
        log(`SKIP auction, already exists id=${already.id} ${item.name}`);
        continue;
      }

      const auction = await createAuction(item, product.id);
      existingAuctions.push(auction);
      created.push({
        auctionId: auction.id,
        productId: product.id,
        name: auction.name || item.name,
        companyId: auction.companyId,
        countryId: auction.countryId,
        status: auction.status,
        startPoints: auction.startPoints,
        limited: auction.limited,
        startTime: auction.startTime,
        endTime: auction.endTime,
        imageUrl: auction.product?.imageUrl || product.imageUrl || null,
      });
      log(`AUCTION ${auction.id} ${item.name} start=${item.startPoints} target=${item.targetPoints} company=${auction.companyId} status=${auction.status}`);
    } catch (error) {
      if (error.auth) {
        log(`Rabihani rejected the write with ${error.message}.`);
        log("Pass the admin Bearer token as the RABIHANI_TOKEN environment variable.");
        log("This dashboard login only stores localStorage key `isLoggedIn` (value `true`).");
        log("If a token exists, copy it from DevTools → Network → any /api request → Authorization header.");
        log(`Detail: ${error.detail || ""}`);
        process.exit(2);
      }
      errors.push({ name: item.name, error: error.message });
      log(`FAIL ${item.name}: ${error.message}`);
    }
  }

  const verifyAuctions = unwrapList((await getJson(`${RAB}/AuctionRooms`)).body);
  const verifyProducts = unwrapList((await getJson(`${RAB}/Products`)).body);
  const verifyCompany = (await getJson(`${RAB}/Companies/${COMPANY_ID}`)).body;
  const companyRecord = verifyCompany?.id ? verifyCompany : verifyCompany?.data;
  const names = selected.map((item) => norm(item.name));

  const matched = verifyAuctions.filter((auction) => {
    const auctionName = norm(auction.name || auction.roomName);
    const productName = norm(auction.product?.name);
    return names.includes(auctionName) || names.includes(productName);
  });

  const duplicates = [];
  const seen = new Map();
  for (const auction of matched) {
    const key = norm(auction.product?.name || auction.name);
    const list = seen.get(key) || [];
    list.push(auction.id);
    seen.set(key, list);
  }
  for (const [name, ids] of seen) {
    if (ids.length > 1) duplicates.push({ name, auctionIds: ids });
  }

  const report = printCompanyLinkReport({
    company: companyRecord,
    auctions: verifyAuctions,
    products: verifyProducts,
    created,
  });

  const summary = {
    createdAt: new Date().toISOString(),
    branchId: BRANCH_ID,
    companyId: COMPANY_ID,
    categoryId: category.id,
    icedMochaLink: {
      productId: 68,
      auctionId: 145,
      productCategoryId: 25,
      auctionCompanyId: 1,
      auctionCountryId: 3,
      auctionIsCancelled: false,
    },
    selected,
    skipped,
    created,
    reused,
    errors,
    duplicates,
    productsLinkedToBubblehope: report.linkedProductIds.size,
    liveAuctionsLinkedToBubblehope: report.live.length,
    linkProblems: report.problems,
  };

  writeFileSync(OUT, JSON.stringify(summary, null, 2));
  log("");
  log(`created=${created.length} reused=${reused.length} errors=${errors.length} duplicates=${duplicates.length} linkProblems=${report.problems.length}`);
  log(`Wrote ${OUT}`);
  if (errors.length || duplicates.length || report.problems.length) process.exit(1);
}

main().catch((error) => {
  log(error.stack || error.message);
  process.exit(1);
});
