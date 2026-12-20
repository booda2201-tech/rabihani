/**
 * Audit partner companies and, only with --apply plus RABIHANI_TOKEN, fill empty
 * profile fields and create missing شركاتنا auctions.
 *
 *   node scripts/setup_partner_companies.mjs
 *   node scripts/setup_partner_companies.mjs --apply
 *
 * Bubblehope auctions are never created or edited here.
 * Items with MISSING_PRICE are never posted.
 * The token is read from the environment only and is not written to disk.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAB = "http://alhendalcompany-001-site7.stempurl.com/api";
const T4_API = "https://alhendalcompany-001-site9.atempurl.com/api/Products/GetAllProducts";
const COUNTRY_ID = 3;
const CATEGORY_ID = 25;
const CATEGORY_NAME = "شركاتنا";
const OUT = join(dirname(fileURLToPath(import.meta.url)), "setup_partner_companies_result.json");

const token = process.env.RABIHANI_TOKEN || "";
const apply = process.argv.includes("--apply");

const COMPANY_FIELDS = {
  requiredOnCreate: ["Name", "CountryId", "Image"],
  optional: [
    "Description",
    "DetailedDescription",
    "HowToEarnPoints",
    "Tier",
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
  ],
  readBackOnCompany: [
    "id",
    "name",
    "imageUrl",
    "description",
    "detailedDescription",
    "howToEarnPoints",
    "tier",
    "tierName",
    "phoneNumber",
    "branches",
    "websiteUrl",
    "facebookUrl",
    "instagramUrl",
    "tikTokUrl",
    "googlePlayUrl",
    "appStoreUrl",
    "countryId",
    "auctions",
  ],
};

const BRANDS = [
  {
    key: "bubblehope",
    label: "Bubblehope",
    names: ["bubblehope", "بابل هوب"],
    skipAuctions: true,
    note: "Already handled by scripts/seed_bubblehope_auctions.mjs. This script does not create or edit its auctions.",
    fills: {},
    publishedNotes: [],
    items: [],
  },
  {
    key: "forto",
    label: "Forto",
    names: ["forto", "فورتو", "فوترو"],
    skipAuctions: false,
    startScale: "auto",
    fills: {
      websiteUrl: "https://forto-site.vercel.app/",
      phoneNumber: "01031555255",
      instagramUrl: "https://www.instagram.com/forto.car.care/",
      facebookUrl: "https://www.facebook.com/profile.php?id=61586214549326",
      detailedDescription: "أعلى معايير الجودة في الميكانيكا، السمكرة، والنانو سيراميك.",
    },
    publishedNotes: [
      "email fortocars@gmail.com is published; the company form has no email field",
      "published address: محطة فيول أب (Fuel Up) على الطريق الدائري - الهرم، الجيزة",
      "TikTok, Google Play, and App Store are not published",
    ],
    items: [
      { name: "غسيل كيميائي كامل", division: "FORTO CAR CARE", description: "غسيل كيميائي كامل للمحرك والداخلية والجنوط داخل منطقة الغسيل.", imageUrl: "https://forto-site.vercel.app/brand/place-front.jpg", durationDays: 10, OFFICIAL_PRICE_EGP: null },
      { name: "تلميع وإزالة الخدوش", division: "FORTO CAR CARE", description: "تلميع احترافي وإزالة الخدوش مع عناية دقيقة بدهان السيارة.", imageUrl: "https://forto-site.vercel.app/brand/detailing-coupe.jpg", durationDays: 14, OFFICIAL_PRICE_EGP: null },
      { name: "إزالة الأسمنت والقطران من الدهان", division: "FORTO CAR CARE", description: "إزالة بقايا الأسمنت والقطران من الدهان وإرجاع لمعته.", imageUrl: "https://forto-site.vercel.app/brand/place-angle.jpg", durationDays: 12, OFFICIAL_PRICE_EGP: null },
      { name: "فحص وصيانة المحرك", division: "FORTO SERVICE", description: "باقة فحص وصيانة محرك بنطاق ثابت.", imageUrl: "https://forto-site.vercel.app/brand/workshop.jpg", durationDays: 18, OFFICIAL_PRICE_EGP: null },
      { name: "العفشة ونظام التعليق", division: "FORTO SERVICE", description: "باقة فحص وضبط ثابتة للعفشة ونظام التعليق.", imageUrl: "https://forto-site.vercel.app/brand/workshop.jpg", durationDays: 16, OFFICIAL_PRICE_EGP: null },
      { name: "نانو سيراميك", division: "FORTO PROTECTION", description: "طبقة نانو سيراميك لحماية الدهان ولمعان عميق.", imageUrl: "https://forto-site.vercel.app/brand/paint-booth.jpg", durationDays: 21, OFFICIAL_PRICE_EGP: null },
    ],
  },
  {
    key: "t4",
    label: "T4 Tea",
    names: ["t4tea", "t4 tea", "تي فور تي"],
    skipAuctions: false,
    startScale: "tea",
    fills: { websiteUrl: "https://t4tea.shop/" },
    publishedNotes: [
      "logo https://t4tea.shop/assets/imges/logo.png",
      "phone, email, address, and social profiles are not published (footer links are href=#)",
    ],
    t4Ids: [
      { id: 89, durationDays: 7 },
      { id: 61, durationDays: 6 },
      { id: 65, durationDays: 6 },
      { id: 75, durationDays: 6 },
      { id: 81, durationDays: 5 },
      { id: 69, durationDays: 5 },
      { id: 74, durationDays: 5 },
      { id: 72, durationDays: 5 },
    ],
    items: [],
  },
  {
    key: "saeid",
    label: "شاي الصعيد",
    names: ["شاي الصعيد", "el saeid", "elsaeid", "elsaeed"],
    skipAuctions: false,
    startScale: "tea",
    fills: {
      websiteUrl: "https://elsaeidtea.com/",
      phoneNumber: "0096563635575",
    },
    publishedNotes: [
      "email alhendal01@gmail.com is published; the company form has no email field",
      "logo https://elsaeidtea.com/assets/logo.png",
      "shop prices are labeled د.ك / KWD, not EGP",
      "catalog API https://elsaeedtea.somee.com/api/ does not resolve",
      "no branch address or social profile URL is published",
    ],
    items: [],
  },
];

function log(msg) {
  process.stdout.write(`${msg}\n`);
}

function norm(name) {
  return String(name || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function blank(value) {
  return value == null || String(value).trim() === "";
}

function targetPoints(price) {
  return Math.round(price * 1.3);
}

function startPoints(price, scale) {
  if (scale === "auto") return Math.min(150, Math.max(50, Math.round(price * 0.05)));
  return Math.min(45, Math.max(15, Math.round(price * 0.07)));
}

function priceOf(item) {
  const price = Number(item.OFFICIAL_PRICE_EGP);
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
  return [];
}

function liveState(auction, now) {
  if (auction?.isCancelled) return "muted";
  if (auction?.winner) return "won";
  const start = new Date(auction.startTime).getTime();
  const end = new Date(auction.endTime).getTime();
  if (now < start) return "soon";
  if (now >= start && now < end && auction.status !== 2) return "live";
  return "ended";
}

function linkedTo(auction, company) {
  const own = new Set((company.auctions || []).map((row) => String(row.id)));
  return String(auction.companyId) === String(company.id) || own.has(String(auction.id));
}

function pad(value, width) {
  const text = String(value ?? "");
  return text.length >= width ? text : text + " ".repeat(width - text.length);
}

function printTable(rows) {
  const headers = ["brand", "name", "officialPrice", "targetPoints", "startPoints", "duration", "imageUrl", "status"];
  const lines = rows.map((row) => [
    row.brand,
    row.name,
    row.officialPrice == null ? "MISSING_PRICE" : `${row.officialPrice} EGP`,
    row.targetPoints == null ? "—" : String(row.targetPoints),
    row.startPoints == null ? "—" : String(row.startPoints),
    row.durationDays ? `${row.durationDays}d` : "—",
    row.imageUrl || "MISSING",
    row.status,
  ]);
  const widths = headers.map((header, index) => Math.max(header.length, ...lines.map((line) => line[index].length)));
  const fmt = (cols) => cols.map((col, index) => pad(col, widths[index])).join("  ");
  log(fmt(headers));
  log(widths.map((width) => "-".repeat(width)).join("  "));
  for (const line of lines) log(fmt(line));
}

function matchCompany(companies, brand) {
  const aliases = new Set(brand.names.map(norm));
  return companies.filter((company) => aliases.has(norm(company.name)));
}

async function loadT4Items(brand) {
  const res = await getJson(T4_API);
  if (!res.ok || !Array.isArray(res.body)) {
    return brand.t4Ids.map((pick) => ({
      name: `T4 product ${pick.id}`,
      division: "T4 Tea",
      description: "",
      imageUrl: "",
      durationDays: pick.durationDays,
      OFFICIAL_PRICE_EGP: null,
      status: "MISSING",
    }));
  }
  const byId = new Map(res.body.map((product) => [product.id, product]));
  return brand.t4Ids.map((pick) => {
    const product = byId.get(pick.id);
    if (!product) {
      return { name: `T4 product ${pick.id}`, division: "T4 Tea", imageUrl: "", durationDays: pick.durationDays, OFFICIAL_PRICE_EGP: null, status: "MISSING" };
    }
    const price = Number(product.price);
    return {
      name: product.name,
      division: product.categoryName || "T4 Tea",
      description: String(product.description || product.name).replace(/\s+/g, " ").trim(),
      imageUrl: (product.imageUrls || [])[0] || "",
      durationDays: pick.durationDays,
      OFFICIAL_PRICE_EGP: price > 0 ? price : null,
      status: price > 0 ? "READY" : "MISSING_PRICE",
    };
  });
}

function rowFrom(brand, item) {
  const price = priceOf(item);
  const blocked = item.status === "MISSING" || price == null || !item.imageUrl;
  return {
    brand: brand.label,
    name: item.name,
    officialPrice: price,
    targetPoints: price == null ? null : targetPoints(price),
    startPoints: price == null ? null : startPoints(price, brand.startScale),
    durationDays: item.durationDays,
    imageUrl: item.imageUrl,
    description: item.description,
    status: item.status || (blocked ? "MISSING_PRICE" : "READY"),
  };
}

async function downloadImage(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error(`image ${res.status} ${url}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length < 1000) throw new Error(`image too small ${url}`);
  const type = (res.headers.get("content-type") || "image/jpeg").split(";")[0];
  const ext = type.includes("png") ? "png" : "jpg";
  return { bytes, type: type.startsWith("image/") ? type : "image/jpeg", filename: `image.${ext}` };
}

function textFields(company, fills) {
  const next = {
    Description: company.description || "",
    DetailedDescription: company.detailedDescription || "",
    HowToEarnPoints: company.howToEarnPoints || "",
    PhoneNumber: company.phoneNumber || "",
    WebsiteUrl: company.websiteUrl || "",
    FacebookUrl: company.facebookUrl || "",
    InstagramUrl: company.instagramUrl || "",
    TikTokUrl: company.tikTokUrl || "",
    GooglePlayUrl: company.googlePlayUrl || "",
    AppStoreUrl: company.appStoreUrl || "",
  };
  const changes = [];
  for (const [field, value] of Object.entries(fills)) {
    const key = field.charAt(0).toUpperCase() + field.slice(1);
    if (blank(next[key]) && !blank(value)) {
      next[key] = value;
      changes.push(`${field}: ${value}`);
    }
  }
  return { next, changes };
}

async function updateCompany(company, fills) {
  const { next } = textFields(company, fills);
  const image = await downloadImage(company.imageUrl);
  const form = new FormData();
  form.append("Id", String(company.id));
  form.append("Name", company.name);
  for (const [key, value] of Object.entries(next)) form.append(key, value);
  form.append("Tier", String(company.tier ?? 0));
  form.append("CountryId", String(company.countryId || COUNTRY_ID));
  (company.branches || []).forEach((branch, index) => {
    form.append(`Branches[${index}].Name`, branch.name || "");
    form.append(`Branches[${index}].Address`, branch.address || "");
    form.append(`Branches[${index}].WorkingHours`, branch.workingHours || "");
  });
  form.append("Image", new Blob([image.bytes], { type: image.type }), image.filename);
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(`${RAB}/Companies/${company.id}`, { method: "PUT", headers, body: form, signal: AbortSignal.timeout(120000) });
  if (res.status === 401 || res.status === 403) {
    const error = new Error(`AUTH ${res.status}`);
    error.auth = true;
    throw error;
  }
  if (!res.ok) throw new Error(`company ${res.status} ${(await res.text()).slice(0, 300)}`);
}

async function createProduct(item, companyId) {
  const image = await downloadImage(item.imageUrl);
  const form = new FormData();
  form.append("Name", item.name);
  form.append("Price", String(item.officialPrice));
  form.append("Quantity", "20");
  form.append("CategoryId", String(CATEGORY_ID));
  form.append("CompanyId", String(companyId));
  form.append("Description", item.description || item.name);
  form.append("CountryCode", "EG");
  form.append("Image", new Blob([image.bytes], { type: image.type }), image.filename);
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(`${RAB}/Products`, { method: "POST", headers, body: form, signal: AbortSignal.timeout(120000) });
  const text = await res.text();
  if (res.status === 401 || res.status === 403) {
    const error = new Error(`AUTH ${res.status}`);
    error.auth = true;
    throw error;
  }
  if (!res.ok) throw new Error(`product ${res.status} ${text.slice(0, 300)}`);
  const body = JSON.parse(text);
  const created = body?.data || body;
  if (!created?.id) throw new Error("product response missing id");
  return created;
}

async function createAuction(item, productId, companyId) {
  const now = new Date();
  const payload = {
    roomName: item.name,
    productId,
    startPoints: item.startPoints,
    startTime: new Date(now.getTime() - 30000).toISOString(),
    endTime: new Date(now.getTime() + item.durationDays * 86400000).toISOString(),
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
    throw error;
  }
  if (!res.ok) throw new Error(`auction ${res.status} ${String(res.text || "").slice(0, 300)}`);
  const created = res.body?.data || res.body;
  if (created?.companyId == null || Number(created.companyId) !== Number(companyId)) {
    throw new Error(`Auction ${created?.id} companyId ${created?.companyId}, expected ${companyId}`);
  }
  if (Number(created.countryId) !== COUNTRY_ID || created.isCancelled === true) {
    throw new Error(`Auction ${created.id} country/cancelled mismatch`);
  }
  return created;
}

function printVerification(company, auctions, products, created) {
  const now = Date.now();
  const own = new Set((company.auctions || []).map((row) => String(row.id)));
  const entered = auctions.filter((auction) => linkedTo(auction, company));
  const live = entered.filter((auction) => liveState(auction, now) === "live");
  const productIds = new Set(entered.map((auction) => auction.product?.id).filter((id) => id != null).map(String));
  log("");
  log(`/comp/${company.id} ${company.name}`);
  log(`Products linked: ${productIds.size}`);
  log(`Live auctions: ${live.length}`);
  const problems = [];
  for (const row of created) {
    const auction = auctions.find((item) => String(item.id) === String(row.auctionId));
    const product = products.find((item) => String(item.id) === String(row.productId));
    const ok = Number(auction?.companyId) === Number(company.id)
      && Number(auction?.countryId) === COUNTRY_ID
      && auction?.isCancelled === false
      && own.has(String(auction?.id))
      && Number(product?.categoryId) === CATEGORY_ID
      && liveState(auction, now) === "live";
    log(`${ok ? "OK" : "MISMATCH"}  ${row.name}  product=${row.productId}  auction=${row.auctionId}  companyId=${auction?.companyId ?? "missing"}`);
    if (!ok) problems.push(row.name);
  }
  return problems;
}

async function main() {
  const [companiesRes, productsRes, auctionsRes, categoriesRes] = await Promise.all([
    getJson(`${RAB}/Companies`),
    getJson(`${RAB}/Products`),
    getJson(`${RAB}/AuctionRooms`),
    getJson(`${RAB}/Categories`),
  ]);
  for (const [label, res] of [["Companies", companiesRes], ["Products", productsRes], ["AuctionRooms", auctionsRes], ["Categories", categoriesRes]]) {
    if (!res.ok) throw new Error(`${label} ${res.status}`);
  }
  const companies = unwrapList(companiesRes.body);
  const products = unwrapList(productsRes.body);
  const auctions = unwrapList(auctionsRes.body);
  const category = unwrapList(categoriesRes.body).find((item) => Number(item.id) === CATEGORY_ID);
  if (!category || norm(category.name) !== norm(CATEGORY_NAME)) {
    throw new Error(`Category ${CATEGORY_ID} is not ${CATEGORY_NAME}`);
  }

  const now = Date.now();
  log(apply ? "MODE apply" : "MODE dry-run (no POST/PUT)");
  log("");
  log("Companies");
  log("id  name  auctions  live");
  for (const company of companies) {
    const rows = auctions.filter((auction) => linkedTo(auction, company));
    const live = rows.filter((auction) => liveState(auction, now) === "live").length;
    log(`${company.id}  ${company.name}  ${rows.length}  ${live}`);
  }
  log("");
  log("Required on create: " + COMPANY_FIELDS.requiredOnCreate.join(", "));
  log("Optional: " + COMPANY_FIELDS.optional.join(", "));
  log("GET /Companies/{id} fields: " + COMPANY_FIELDS.readBackOnCompany.join(", "));
  log("");

  const plan = [];
  for (const brand of BRANDS) {
    const matches = matchCompany(companies, brand);
    log(`## ${brand.label}`);
    if (matches.length === 0) {
      log("MISSING company. Not created in dry-run.");
      log(`Create needs: ${COMPANY_FIELDS.requiredOnCreate.join(", ")}`);
      continue;
    }
    if (matches.length > 1) {
      log("STOP: multiple matches " + matches.map((company) => `${company.id}:${company.name}`).join(", "));
      continue;
    }
    const company = matches[0];
    const { changes } = textFields(company, brand.fills);
    log(`id ${company.id}  ${company.name}  countryId ${company.countryId}  auctions ${(company.auctions || []).length}`);
    if (brand.note) log(brand.note);
    if (changes.length) {
      for (const change of changes) log(`fill empty ${change}`);
    } else {
      log("no empty profile fields to fill from published data");
    }
    for (const note of brand.publishedNotes || []) log(`note: ${note}`);

    let items = brand.items;
    if (brand.t4Ids) items = await loadT4Items(brand);
    for (const item of items) {
      const row = rowFrom(brand, item);
      row.companyId = company.id;
      row.changes = changes;
      plan.push(row);
    }
    if (brand.skipAuctions) log("auctions: skipped");
    log("");
  }

  if (plan.length) {
    log("Curated auctions");
    printTable(plan);
  }
  log("");
  log("Bubblehope is not in the create table. Iced Mocha stays untouched.");
  log("Forto services stay MISSING_PRICE until OFFICIAL_PRICE_EGP is set in this file.");
  log("شاي الصعيد has no published EGP pack prices, so no tea auctions are queued.");

  if (!apply) {
    log("Dry-run only. Pass --apply and RABIHANI_TOKEN after reviewing this output.");
    return;
  }
  if (!token) {
    log("STOP: --apply requires RABIHANI_TOKEN. No request was sent.");
    process.exit(2);
  }

  const created = [];
  const errors = [];
  const refreshedCompanies = unwrapList((await getJson(`${RAB}/Companies`)).body);
  for (const brand of BRANDS) {
    if (brand.skipAuctions) continue;
    const company = matchCompany(refreshedCompanies, brand)[0];
    if (!company) continue;
    const { changes } = textFields(company, brand.fills);
    if (changes.length) {
      try {
        await updateCompany(company, brand.fills);
        log(`UPDATED company ${company.id} ${company.name}`);
      } catch (error) {
        if (error.auth) {
          log("Auth failed. No further writes.");
          process.exit(2);
        }
        errors.push({ name: company.name, error: error.message });
        log(`FAIL company ${company.name}: ${error.message}`);
      }
    }
  }

  const productByName = new Map(products.map((product) => [norm(product.name), product]));
  const knownAuctions = [...auctions];
  for (const item of plan) {
    if (item.status !== "READY") {
      log(`SKIP ${item.brand} / ${item.name} (${item.status})`);
      continue;
    }
    try {
      let product = productByName.get(norm(item.name));
      if (!product) {
        product = await createProduct(item, item.companyId);
        productByName.set(norm(item.name), product);
        log(`PRODUCT ${product.id} ${item.name}`);
      }
      const existing = knownAuctions.find((auction) => {
        const same = norm(auction.name) === norm(item.name) || norm(auction.product?.name) === norm(item.name);
        return same && Number(auction.companyId) === Number(item.companyId);
      });
      if (existing) {
        log(`SKIP auction ${existing.id} ${item.name}`);
        continue;
      }
      const auction = await createAuction(item, product.id, item.companyId);
      knownAuctions.push(auction);
      created.push({ auctionId: auction.id, productId: product.id, name: item.name, companyId: item.companyId });
      log(`AUCTION ${auction.id} ${item.name} company=${auction.companyId}`);
    } catch (error) {
      if (error.auth) {
        log("Auth failed. No further writes.");
        process.exit(2);
      }
      errors.push({ name: item.name, error: error.message });
      log(`FAIL ${item.name}: ${error.message}`);
    }
  }

  const verifyAuctions = unwrapList((await getJson(`${RAB}/AuctionRooms`)).body);
  const verifyProducts = unwrapList((await getJson(`${RAB}/Products`)).body);
  const problems = [];
  const companyIds = [...new Set(created.map((row) => row.companyId))];
  for (const companyId of companyIds) {
    const companyRes = await getJson(`${RAB}/Companies/${companyId}`);
    const company = companyRes.body?.id ? companyRes.body : companyRes.body?.data;
    problems.push(...printVerification(company, verifyAuctions, verifyProducts, created.filter((row) => row.companyId === companyId)));
  }
  writeFileSync(OUT, JSON.stringify({ createdAt: new Date().toISOString(), created, errors, problems }, null, 2));
  log(`created=${created.length} errors=${errors.length} linkProblems=${problems.length}`);
  if (errors.length || problems.length) process.exit(1);
}

main().catch((error) => {
  log(error.stack || error.message);
  process.exit(1);
});
