const ARABIC_RE = /[\u0600-\u06FF]/;

export function hasArabic(text?: string | null): boolean {
  return !!text && ARABIC_RE.test(text);
}

export function cleanText(text?: string | null): string {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

export function productArabicName(product: any): string {
  const nameAr = cleanText(product?.nameAr);
  if (nameAr) return nameAr;
  const name = cleanText(product?.name);
  return hasArabic(name) ? name : name;
}

export function productEnglishName(product: any): string {
  const name = cleanText(product?.name);
  const nameAr = cleanText(product?.nameAr);
  if (name && name !== nameAr && !hasArabic(name)) return name;
  return '';
}

export function productArabicDescription(product: any): string {
  const descriptionAr = cleanText(product?.descriptionAr);
  if (descriptionAr) return descriptionAr;
  const description = cleanText(product?.description);
  return hasArabic(description) ? description : description;
}

export function auctionArabicName(room: any): string {
  return cleanText(room?.nameAr)
    || productArabicName(room?.product)
    || cleanText(room?.name || room?.roomName);
}

export function auctionEnglishName(room: any): string {
  const roomName = cleanText(room?.name || room?.roomName);
  if (roomName && !hasArabic(roomName) && roomName !== auctionArabicName(room)) return roomName;
  return productEnglishName(room?.product);
}

export function categoryArabicName(item: any): string {
  return cleanText(item?.categoryNameAr || item?.nameAr)
    || cleanText(item?.categoryName || item?.name);
}

export function adArabicTitle(ad: any): string {
  return cleanText(ad?.titleAr) || cleanText(ad?.title);
}

export function adEnglishTitle(ad: any): string {
  const title = cleanText(ad?.title);
  const titleAr = adArabicTitle(ad);
  if (title && title !== titleAr && !hasArabic(title)) return title;
  return '';
}

export function adArabicDescription(ad: any): string {
  const descriptionAr = cleanText(ad?.descriptionAr);
  if (descriptionAr) return descriptionAr;
  const description = cleanText(ad?.description);
  return hasArabic(description) ? description : '';
}

export function adEnglishDescription(ad: any): string {
  const description = cleanText(ad?.description);
  const descriptionAr = adArabicDescription(ad);
  if (description && description !== descriptionAr && !hasArabic(description)) return description;
  return '';
}
