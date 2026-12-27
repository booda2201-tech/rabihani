/**
 * Add 6 fixed-scope Forto Car Center services to live Rabihani auctions
 * under partner company FORTO (resolved from GET /api/Companies, not guessed).
 *
 * Prices are NOT invented. Set OFFICIAL_PRICE_EGP on each service below, then:
 *   node scripts/seed_forto_auctions.mjs
 *
 * If the admin API requires a bearer token, pass it as RABIHANI_TOKEN.
 * Re-running skips a service name that already has a Forto auction.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAB = "http://alhendalcompany-001-site7.stempurl.com/api";
const SITE = "https://forto-site.vercel.app";
const COUNTRY_ID = 3;
const PARTNER_CATEGORY_ID = 25;
const PARTNER_CATEGORY_NAME = "شركاتنا";
const OUT = join(dirname(fileURLToPath(import.meta.url)), "seed_forto_auctions_result.json");

/**
 * Titles and photos are the published forto-site.vercel.app division assets.
 * OFFICIAL_PRICE_EGP stays null until a real menu price is confirmed.
 * The marketing site, the booking API (نانو سيراميك is price null / OnBooking),
 * and the local cashier catalog do not publish these exact package prices.
 */
const SERVICES = [
  {
    name: "غسيل كيميائي كامل",
    division: "FORTO CAR CARE",
    description: "غسيل كيميائي كامل للمحرك والداخلية والجنوط داخل منطقة الغسيل.",
    imageUrl: `${SITE}/brand/place-front.jpg`,
    durationDays: 10,
    OFFICIAL_PRICE_EGP: null,
  },
  {
    name: "تلميع وإزالة الخدوش",
    division: "FORTO CAR CARE",
    description: "تلميع احترافي وإزالة الخدوش مع عناية دقيقة بدهان السيارة.",
    imageUrl: `${SITE}/brand/detailing-coupe.jpg`,
    durationDays: 14,
    OFFICIAL_PRICE_EGP: null,
  },
  {
    name: "إزالة الأسمنت والقطران من الدهان",
    division: "FORTO CAR CARE",
    description: "إزالة بقايا الأسمنت والقطران من الدهان وإرجاع لمعته.",
    imageUrl: `${SITE}/brand/place-angle.jpg`,
    durationDays: 12,
    OFFICIAL_PRICE_EGP: null,
  },
  {
    name: "فحص وصيانة المحرك",
    division: "FORTO SERVICE",
    description: "باقة فحص وصيانة محرك بنطاق ثابت على إيد فنيين متخصصين.",
    imageUrl: `${SITE}/brand/workshop.jpg`,
    durationDays: 18,
    OFFICIAL_PRICE_EGP: null,
  },
  {
    name: "العفشة ونظام التعليق",
    division: "FORTO SERVICE",
    description: "باقة فحص وضبط ثابتة للعفشة ونظام التعليق.",
    imageUrl: `${SITE}/brand/workshop.jpg`,
    durationDays: 16,
    OFFICIAL_PRICE_EGP: null,
  },
  {
    name: "نانو سيراميك",
    division: "FORTO PROTECTION",
    description: "طبقة نانو سيراميك لحماية الدهان ولمعان عميق.",
    imageUrl: `${SITE}/brand/paint-booth.jpg`,
    durationDays: 21,
    OFFICIAL_PRICE_EGP: null,
  },
];

const COMPANY_CREATE_FIELDS = [
  "Name (required)",
  "CountryId (required, Egypt = 3)",
  "Image file (required on create)",
  "Tier",
  "Description",
  "DetailedDescription",
  "HowToEarnPoints",
  "PhoneNumber",
  "WebsiteUrl",
  "FacebookUrl",
  "InstagramUrl",
  "TikTokUrl",
  "GooglePlayUrl",
  "AppStoreUrl",
  "Branches[n].Name",
  "Branches[n].Address",
  "Branches[n].WorkingHours",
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

function isFortoName(name) {
  const value = norm(name);
  return value === "forto" || value === "فورتو";
}

function targetPoints(price) {
  return Math.round(price * 1.3);
}

function startPoints(price) {
  return Math.min(150, Math.max(50, Math.round(price * 0.05)));
}

function officialPrice(service) {
  const price = Number(service.OFFICIAL_PRICE_EGP);
  return Number.isFinite(price) && price > 0 ? price : null;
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

function authStop(label, status) {
  log(`Rabihani ${label} returned ${status}.`);
  log("Pass the admin Bearer token as the RABIHANI_TOKEN environment variable.");
  log("This dashboard login only stores localStorage key `isLoggedIn` (value `true`).");
  log("If a token exists, copy it from DevTools → Network → Authorization header.");
  process.exit(2);
}

function pad(value, width) {
  const text = String(value ?? "");
  return text.length >= width ? text : text + " ".repeat(width - text.length);
}

function printTable(rows) {
  const headers = ["name", "division", "officialPrice", "targetPoints", "startPoints", "duration", "imageUrl"];
  const lines = rows.map((row) => [
    row.name,
    row.division,
    row.officialPrice == null ? "REQUIRED" : `${row.officialPrice} EGP`,
    row.targetPoints == null ? "—" : String(row.targetPoints),
    row.startPoints == null ? "—" : String(row.startPoints),
    `${row.durationDays}d`,
    row.imageUrl,
  ]);
  const widths = headers.map((header, index) =>
    Math.max(header.length, ...lines.map((line) => line[index].length))
  );
  const fmt = (cols) => cols.map((col, index) => pad(col, widths[index])).join("  ");
  log(fmt(headers));
  log(widths.map((width) => "-".repeat(width)).join("  "));
  for (const line of lines) log(fmt(line));
}

async function downloadImage(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error(`image ${res.status} ${url}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length < 5000) throw new Error(`image too small (${bytes.length}) ${url}`);
  const type = (res.headers.get("content-type") || "image/jpeg").split(";")[0];
  const ext = type.includes("png") ? "png" : "jpg";
  return { bytes, type: type.startsWith("image/") ? type : "image/jpeg", filename: `service.${ext}` };
}

async function createProduct(item, companyId) {
  const image = await downloadImage(item.imageUrl);
  const form = new FormData();
  form.append("Name", item.name);
  form.append("Price", String(item.officialPrice));
  form.append("Quantity", "20");
  form.append("CategoryId", String(PARTNER_CATEGORY_ID));
  form.append("CompanyId", String(companyId));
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
  if (!created?.id) throw new Error(`product response missing id ${(text || "").slice(0, 400)}`);
  if (created.categoryId != null && Number(created.categoryId) !== PARTNER_CATEGORY_ID) {
    throw new Error(`Product ${created.id} saved with categoryId ${created.categoryId}, expected ${PARTNER_CATEGORY_ID}`);
  }
  return created;
}

async function createAuction(item, productId, companyId) {
  const now = new Date();
  const start = new Date(now.getTime() - 30 * 1000);
  const end = new Date(now.getTime() + item.durationDays * 24 * 60 * 60 * 1000);
  const payload = {
    roomName: item.name,
    productId,
    startPoints: item.startPoints,
    startTime: start.toISOString(),
    endTime: end.toISOString(),
    limited: item.targetPoints,
    countryId: COUNTRY_ID,
    companyId,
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
  if (created?.companyId == null || Number(created.companyId) !== companyId) {
    throw new Error(`Auction ${created?.id} saved with companyId ${created?.companyId}, expected ${companyId}`);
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
  const companyId = company.id;
  const ownIds = new Set((company?.auctions || []).map((row) => String(row.id)));
  const entered = auctions.filter((auction) => linkedToCompany(auction, company));
  const live = entered.filter((auction) => auctionState(auction, now) === "live");
  const linkedProductIds = new Set(
    entered.map((auction) => auction.product?.id).filter((id) => id != null).map(String)
  );

  log("");
  log(`/comp/${companyId} source: GET /api/Companies/${companyId} + GET /api/AuctionRooms + GET /api/Products`);
  log(`Products linked to ${company.name} (id ${companyId}): ${linkedProductIds.size}`);
  log(`Live auctions linked to ${company.name} (id ${companyId}): ${live.length}`);
  log("Newly created:");
  if (!created.length) log("  (none this run)");

  const problems = [];
  for (const row of created) {
    const auction = auctions.find((item) => String(item.id) === String(row.auctionId));
    const product = products.find((item) => String(item.id) === String(row.productId));
    const onCompanyList = auction ? ownIds.has(String(auction.id)) : false;
    const companyOk = Number(auction?.companyId) === Number(companyId);
    const countryOk = Number(auction?.countryId) === COUNTRY_ID;
    const notCancelled = auction?.isCancelled === false;
    const categoryOk = Number(product?.categoryId) === PARTNER_CATEGORY_ID
      && norm(product?.categoryName) === norm(PARTNER_CATEGORY_NAME)
      && Number(auction?.product?.categoryId) === PARTNER_CATEGORY_ID;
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

function stopForMissingPrices(rows) {
  log("");
  log("STOP: no POST was sent. These services have no published official EGP price.");
  log("Fill OFFICIAL_PRICE_EGP in scripts/seed_forto_auctions.mjs, then run the script again.");
  for (const row of rows) {
    if (row.officialPrice == null) {
      log(`- ${row.name} | ${row.division} | OFFICIAL_PRICE_EGP: null`);
    }
  }
  process.exit(3);
}

async function main() {
  const [companiesRes, productsRes, auctionsRes, categoriesRes] = await Promise.all([
    getJson(`${RAB}/Companies`),
    getJson(`${RAB}/Products`),
    getJson(`${RAB}/AuctionRooms`),
    getJson(`${RAB}/Categories`),
  ]);

  for (const [label, res] of [
    ["Companies", companiesRes],
    ["Products", productsRes],
    ["AuctionRooms", auctionsRes],
    ["Categories", categoriesRes],
  ]) {
    if (res.status === 401 || res.status === 403) authStop(label, res.status);
    if (!res.ok) throw new Error(`${label} ${res.status}`);
  }

  const companies = unwrapList(companiesRes.body);
  const matches = companies.filter((company) => isFortoName(company.name));
  if (matches.length === 0) {
    log("STOP: فورتو / Forto does not exist in GET /api/Companies.");
    log("No company was created, and nothing was attached to Bubblehope.");
    log("POST /api/Companies (multipart) required fields from the companies form:");
    for (const field of COMPANY_CREATE_FIELDS) log(`- ${field}`);
    process.exit(4);
  }
  if (matches.length > 1) {
    log("STOP: more than one Forto company matched. Refusing to guess.");
    for (const company of matches) log(`- id=${company.id} name=${company.name}`);
    process.exit(4);
  }

  const company = matches[0];
  const companyId = Number(company.id);
  const category = unwrapList(categoriesRes.body).find((item) => Number(item.id) === PARTNER_CATEGORY_ID);
  if (!category || norm(category.name) !== norm(PARTNER_CATEGORY_NAME)) {
    throw new Error(`Category ${PARTNER_CATEGORY_ID} is not ${PARTNER_CATEGORY_NAME}`);
  }

  const existingProducts = unwrapList(productsRes.body);
  const existingAuctions = unwrapList(auctionsRes.body);
  const productByName = new Map(existingProducts.map((product) => [norm(product.name), product]));
  const rows = SERVICES.map((service) => {
    const price = officialPrice(service);
    return {
      ...service,
      officialPrice: price,
      targetPoints: price == null ? null : targetPoints(price),
      startPoints: price == null ? null : startPoints(price),
    };
  });

  if (rows.length < 5 || rows.length > 7) {
    throw new Error(`Expected 5–7 services, got ${rows.length}`);
  }

  log(`Company ${company.name} id ${companyId}, countryId ${company.countryId}. Category ${category.name} id ${category.id}.`);
  log("Product fields: CategoryId=25, CompanyId=" + companyId + ".");
  log("Auction fields: companyId=" + companyId + ", countryId=3, isCancelled=false.");
  log("Existing Forto auctions: " + existingAuctions.filter((auction) => Number(auction.companyId) === companyId).length);
  log("");
  printTable(rows);

  if (rows.some((row) => row.officialPrice == null)) stopForMissingPrices(rows);

  const created = [];
  const reused = [];
  const errors = [];

  for (const item of rows) {
    try {
      let product = productByName.get(norm(item.name));
      if (product) {
        reused.push({ productId: product.id, name: product.name, reason: "product already exists" });
      } else {
        product = await createProduct(item, companyId);
        productByName.set(norm(item.name), product);
        log(`PRODUCT ${product.id} ${item.name} @ ${item.officialPrice} EGP`);
      }

      const already = existingAuctions.find((auction) => {
        const auctionName = norm(auction.name || auction.roomName);
        const productName = norm(auction.product?.name);
        const sameName = auctionName === norm(item.name) || productName === norm(item.name);
        return sameName && Number(auction.companyId) === companyId;
      });
      if (already) {
        reused.push({ auctionId: already.id, name: item.name, reason: "auction already exists" });
        log(`SKIP auction, already exists id=${already.id} ${item.name}`);
        continue;
      }

      const auction = await createAuction(item, product.id, companyId);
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
      });
      log(`AUCTION ${auction.id} ${item.name} start=${item.startPoints} target=${item.targetPoints} company=${auction.companyId}`);
    } catch (error) {
      if (error.auth) {
        log(`Rabihani rejected the write with ${error.message}.`);
        log(`Detail: ${error.detail || ""}`);
        process.exit(2);
      }
      errors.push({ name: item.name, error: error.message });
      log(`FAIL ${item.name}: ${error.message}`);
    }
  }

  const verifyAuctions = unwrapList((await getJson(`${RAB}/AuctionRooms`)).body);
  const verifyProducts = unwrapList((await getJson(`${RAB}/Products`)).body);
  const verifyCompanyRes = await getJson(`${RAB}/Companies/${companyId}`);
  if (verifyCompanyRes.status === 401 || verifyCompanyRes.status === 403) authStop("Company", verifyCompanyRes.status);
  const verifyCompany = verifyCompanyRes.body?.id ? verifyCompanyRes.body : verifyCompanyRes.body?.data;
  const report = printCompanyLinkReport({
    company: verifyCompany,
    auctions: verifyAuctions,
    products: verifyProducts,
    created,
  });

  const summary = {
    createdAt: new Date().toISOString(),
    companyId,
    companyName: company.name,
    categoryId: PARTNER_CATEGORY_ID,
    selected: rows,
    created,
    reused,
    errors,
    productsLinkedToForto: report.linkedProductIds.size,
    liveAuctionsLinkedToForto: report.live.length,
    linkProblems: report.problems,
  };
  writeFileSync(OUT, JSON.stringify(summary, null, 2));
  log("");
  log(`created=${created.length} reused=${reused.length} errors=${errors.length} linkProblems=${report.problems.length}`);
  log(`Wrote ${OUT}`);
  if (errors.length || report.problems.length) process.exit(1);
}

main().catch((error) => {
  log(error.stack || error.message);
  process.exit(1);
});
