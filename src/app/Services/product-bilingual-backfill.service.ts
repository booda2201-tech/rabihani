import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { hasArabic } from './bilingual';
import { CATEGORY_BILINGUAL, PRODUCT_BILINGUAL } from './product-bilingual-map';

const LOCK_KEY = 'rabihani.productBilingualBackfill.lock';
const LOCK_MS = 60000;

@Injectable({
  providedIn: 'root'
})
export class ProductBilingualBackfillService {
  private running = false;

  constructor(
    private api: ApiService,
    private auth: AuthService
  ) {}

  start(): void {
    void this.tick();
  }

  private async tick(): Promise<void> {
    if (this.running || !this.auth.isLoggedIn() || !this.acquireLock()) return;
    this.running = true;
    try {
      await this.backfillCategories();
      await this.backfillProducts();
      await this.backfillAuctions();
    } catch (err) {
      console.error('Bilingual backfill failed', err);
    } finally {
      this.running = false;
    }
  }

  private async backfillCategories(): Promise<void> {
    const response = await firstValueFrom(this.api.getCategories());
    const categories = Array.isArray(response) ? response : (response?.data || []);
    for (const category of categories) {
      const mapped = CATEGORY_BILINGUAL[Number(category.id)];
      if (!mapped || (category.nameAr && category.descriptionAr && !hasArabic(category.name))) continue;

      const formData = new FormData();
      formData.append('Name', mapped.name);
      formData.append('NameAr', mapped.nameAr);
      formData.append('Description', mapped.description);
      formData.append('DescriptionAr', mapped.descriptionAr);
      await firstValueFrom(this.api.updateCategory(category.id, formData));
    }
  }

  private async backfillProducts(): Promise<void> {
    const response = await firstValueFrom(this.api.getProducts());
    const products = Array.isArray(response) ? response : (response?.data || []);
    for (const product of products) {
      const mapped = PRODUCT_BILINGUAL[Number(product.id)];
      if (!mapped) continue;
      if (product.name === mapped.name && product.nameAr === mapped.nameAr && product.descriptionAr === mapped.descriptionAr) {
        continue;
      }

      const formData = new FormData();
      formData.append('Name', mapped.name);
      formData.append('NameAr', mapped.nameAr);
      formData.append('Description', mapped.description);
      formData.append('DescriptionAr', mapped.descriptionAr);
      formData.append('Price', String(product.price ?? 0));
      formData.append('CategoryId', String(product.categoryId ?? ''));
      if (product.countryId) formData.append('CountryId', String(product.countryId));

      const image = await this.imageFile(product.imageUrl);
      if (image) formData.append('Image', image);

      await firstValueFrom(this.api.updateProduct(product.id, formData));
    }
  }

  private async backfillAuctions(): Promise<void> {
    const [roomsResponse, productsResponse] = await Promise.all([
      firstValueFrom(this.api.getAuctionRooms()),
      firstValueFrom(this.api.getProducts())
    ]);
    const rooms = Array.isArray(roomsResponse) ? roomsResponse : (roomsResponse?.data || []);
    const products = Array.isArray(productsResponse) ? productsResponse : (productsResponse?.data || []);
    const productsById = new Map<number, any>(products.map((product: any) => [Number(product.id), product]));

    for (const room of rooms) {
      const product: any = productsById.get(Number(room.product?.id || room.productId));
      const mapped = product ? PRODUCT_BILINGUAL[Number(product.id)] : null;
      const roomName = mapped?.name || product?.name || room.name;
      const roomNameAr = mapped?.nameAr || product?.nameAr || room.nameAr;
      if (!roomName || !roomNameAr) continue;
      if (room.name === roomName && room.nameAr === roomNameAr) continue;

      await firstValueFrom(this.api.updateAuctionRoom(room.id, {
        roomName,
        roomNameAr,
        productId: Number(product?.id || room.product?.id),
        startPoints: Number(room.startPoints) || 0,
        startTime: room.startTime,
        endTime: room.endTime,
        limited: room.limited ?? null,
        countryId: room.countryId ?? null,
        companyId: room.companyId ?? null
      }));
    }
  }

  private async imageFile(imageUrl?: string): Promise<File | null> {
    if (!imageUrl) return null;
    try {
      const response = await fetch(imageUrl);
      if (!response.ok) return null;
      const blob = await response.blob();
      const extension = blob.type.includes('png') ? 'png' : 'jpg';
      return new File([blob], `product.${extension}`, { type: blob.type || 'image/jpeg' });
    } catch {
      return null;
    }
  }

  private acquireLock(): boolean {
    const now = Date.now();
    const previous = Number(localStorage.getItem(LOCK_KEY) || 0);
    if (previous && now - previous < LOCK_MS) return false;
    localStorage.setItem(LOCK_KEY, String(now));
    return true;
  }
}
