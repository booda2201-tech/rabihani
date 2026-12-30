import { Injectable } from '@angular/core';
import { Subject, firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';

const LOCK_KEY = 'rabihani.companyAuctionRenewal.lock';
const LOCK_MS = 25000;
const POLL_MS = 30000;
const DEFAULT_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

@Injectable({
  providedIn: 'root'
})
export class CompanyAuctionRenewalService {
  readonly changed$ = new Subject<void>();

  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private api: ApiService,
    private auth: AuthService
  ) {}

  start(): void {
    if (this.timer) return;
    void this.tick();
    this.timer = setInterval(() => void this.tick(), POLL_MS);
  }

  stop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  private async tick(): Promise<void> {
    if (this.running || !this.auth.isLoggedIn() || !this.acquireLock()) return;

    this.running = true;
    try {
      const response = await firstValueFrom(this.api.getAuctionRooms());
      const rooms = Array.isArray(response) ? response : (response?.data || []);
      const created = await this.renewFinishedCompanyAuctions(rooms);
      if (created) this.changed$.next();
    } catch (err) {
      console.error('Company auction renewal failed', err);
    } finally {
      this.running = false;
    }
  }

  private async renewFinishedCompanyAuctions(rooms: any[]): Promise<boolean> {
    const groups = new Map<string, any[]>();

    for (const room of rooms) {
      const productId = this.productIdOf(room);
      if (!room?.companyId || !productId) continue;
      const key = `${room.companyId}:${productId}`;
      const group = groups.get(key) || [];
      group.push(room);
      groups.set(key, group);
    }

    let created = false;
    for (const group of groups.values()) {
      if (group.some(room => this.isOpen(room))) continue;

      const latest = [...group].sort((a, b) => Number(b.id) - Number(a.id))[0];
      if (!latest || latest.isCancelled || !this.isFinished(latest)) continue;

      await this.createReplacement(latest);
      created = true;
    }

    return created;
  }

  private async createReplacement(room: any): Promise<void> {
    const productId = this.productIdOf(room);
    const start = new Date(room.startTime).getTime();
    const end = new Date(room.endTime).getTime();
    const duration = end > start ? end - start : DEFAULT_DURATION_MS;
    const now = Date.now();

    await firstValueFrom(this.api.postAuction({
      roomName: String(room.name || room.product?.name || '').trim(),
      roomNameAr: String(room.nameAr || room.product?.nameAr || room.name || room.product?.name || '').trim(),
      productId,
      startPoints: Number(room.startPoints) || 0,
      startTime: new Date(now).toISOString(),
      endTime: new Date(now + duration).toISOString(),
      limited: room.limited ?? null,
      countryId: room.countryId ?? null,
      companyId: Number(room.companyId)
    }));
  }

  private isOpen(room: any): boolean {
    if (!room || room.isCancelled || room.winner || room.status === 2) return false;
    const now = Date.now();
    const end = new Date(room.endTime).getTime();
    if (!Number.isFinite(end) || now >= end) return false;
    return !this.isTargetReached(room);
  }

  private isFinished(room: any): boolean {
    if (!room || room.isCancelled) return false;
    if (room.winner || room.status === 2) return true;
    const end = new Date(room.endTime).getTime();
    return (Number.isFinite(end) && Date.now() >= end) || this.isTargetReached(room);
  }

  private isTargetReached(room: any): boolean {
    const target = Number(room?.limited) || 0;
    const current = Number(room?.currentHighestBid) || 0;
    return target > 0 && current >= target;
  }

  private productIdOf(room: any): number | null {
    const id = Number(room?.productId || room?.product?.id);
    return Number.isFinite(id) && id > 0 ? id : null;
  }

  private acquireLock(): boolean {
    const now = Date.now();
    const previous = Number(localStorage.getItem(LOCK_KEY) || 0);
    if (previous && now - previous < LOCK_MS) return false;
    localStorage.setItem(LOCK_KEY, String(now));
    return true;
  }
}
