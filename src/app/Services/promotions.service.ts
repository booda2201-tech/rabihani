import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { CustomerAnalytics, LedgerEntry, Recipient, buildAnalytics } from './customer-analytics';

export interface SendNotificationRequest {
  title: string;
  body: string;
  titleEn?: string;
  bodyEn?: string;
  sendToAll: boolean;
  userIds?: string[];
  roomId?: number;
  link?: string;
}

export interface SendResult {
  ok: boolean;
  message: string;
  delivered: number | null;
  failed: number | null;
}

export interface SentNotification {
  id: string;
  sentAt: number;
  title: string;
  body: string;
  titleEn: string;
  bodyEn: string;
  audience: string;
  recipients: number;
  delivered: number | null;
  failed: number | null;
  target: string;
}

interface Page<T> {
  items?: T[];
  page?: number;
  pageSize?: number;
  total?: number;
}

const PAGE_SIZE = 100;
const MAX_PAGES = 200;
const CONCURRENCY = 5;
const CACHE_MS = 2 * 60 * 1000;
const HISTORY_KEY = 'rabihani.sentNotifications';
const HISTORY_LIMIT = 100;

@Injectable({
  providedIn: 'root'
})
export class PromotionsService {
  private cache: { at: number; data: CustomerAnalytics } | null = null;
  private pending: Promise<CustomerAnalytics> | null = null;

  constructor(private http: HttpClient, private api: ApiService) {}

  load(force = false): Promise<CustomerAnalytics> {
    if (!force && this.cache && Date.now() - this.cache.at < CACHE_MS) {
      return Promise.resolve(this.cache.data);
    }
    if (!this.pending) {
      this.pending = this.fetchAll()
        .then(data => {
          this.cache = data.activityAvailable && data.ledgerAvailable ? { at: Date.now(), data } : null;
          return data;
        })
        .finally(() => this.pending = null);
    }
    return this.pending;
  }

  async send(request: SendNotificationRequest): Promise<SendResult> {
    const raw = await firstValueFrom(
      this.http.post(`${this.api.baseUrl}/Notifications/send`, request, { responseType: 'text' })
    );
    return this.parseSendResult(raw);
  }

  errorMessage(err: unknown): string {
    if (!(err instanceof HttpErrorResponse)) return 'حدث خطأ غير متوقع أثناء الإرسال.';
    if (err.status === 0 || err.status >= 500) {
      return 'انقطع الاتصال بالخادم أثناء الإرسال، وقد يكون الإشعار وصل لبعض العملاء. تأكد قبل إعادة الإرسال.';
    }
    if (err.status === 403) return 'حسابك لا يملك صلاحية إرسال الإشعارات.';
    const body = this.parseJson(err.error);
    if (body && typeof body === 'object') {
      const errors = body['errors'];
      if (errors && typeof errors === 'object') {
        const first = Object.values(errors).flat()[0];
        if (first) return `رفض الخادم الإرسال: ${first}`;
      }
      const message = body['message'] || body['detail'] || body['error'] || body['title'];
      if (typeof message === 'string' && message) return `رفض الخادم الإرسال: ${message}`;
    }
    if (typeof err.error === 'string' && err.error.trim() && !err.error.trim().startsWith('<')) {
      return `رفض الخادم الإرسال: ${err.error.trim().slice(0, 200)}`;
    }
    return `رفض الخادم الإرسال (رمز ${err.status}).`;
  }

  history(): SentNotification[] {
    try {
      const list = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  remember(entry: SentNotification): SentNotification[] {
    const list = [entry, ...this.history()].slice(0, HISTORY_LIMIT);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
    } catch {
      // The notification is already sent; losing the local log entry is acceptable.
    }
    return list;
  }

  private async fetchAll(): Promise<CustomerAnalytics> {
    const [recipients, ledger, rooms, companies] = await Promise.all([
      this.fetchPages<Recipient>('Notifications/recipients'),
      this.fetchPages<LedgerEntry>('Points').catch(() => null),
      this.fetchRooms().catch(() => null),
      firstValueFrom(this.api.getCompanies()).catch(() => [] as any[]),
    ]);
    return buildAnalytics({
      recipients,
      ledger,
      rooms,
      companies: Array.isArray(companies) ? companies : [],
    });
  }

  private async fetchPages<T>(path: string): Promise<T[]> {
    const get = (page: number) => firstValueFrom(this.http.get<Page<T>>(`${this.api.baseUrl}/${path}`, {
      params: new HttpParams().set('page', page).set('pageSize', PAGE_SIZE),
    }));
    const first = await get(1);
    const items = [...(first.items || [])];
    const size = first.pageSize || items.length || PAGE_SIZE;
    const pages = Math.min(MAX_PAGES, Math.ceil((first.total || 0) / size));
    const rest = Array.from({ length: Math.max(0, pages - 1) }, (_, i) => i + 2);
    const results = await this.pool(rest, get);
    results.forEach(result => items.push(...(result.items || [])));
    return items;
  }

  private async fetchRooms(): Promise<any[]> {
    const res = await firstValueFrom(this.api.getAuctionRooms());
    const rooms: any[] = Array.isArray(res) ? res : (res?.data || []);
    // The list endpoint omits bids, so load details for every room that shows activity.
    return this.pool(rooms, async room => {
      const active = room.highestBidderName || room.highestBidAt || room.currentHighestBid || room.winner;
      if (!active || room.bids?.length) return room;
      return firstValueFrom(this.api.getAuctionRoomById(room.id));
    });
  }

  private async pool<T, R>(items: T[], task: (item: T) => Promise<R>): Promise<R[]> {
    const results: R[] = new Array(items.length);
    let next = 0;
    const worker = async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await task(items[index]);
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));
    return results;
  }

  private parseSendResult(raw: string): SendResult {
    const body = this.parseJson(raw);
    if (!body || typeof body !== 'object') {
      return { ok: true, message: (raw || '').trim().slice(0, 200), delivered: null, failed: null };
    }
    const data = body['data'] && typeof body['data'] === 'object' ? body['data'] : body;
    const pick = (pattern: RegExp): number | null => {
      const key = Object.keys(data).find(k => pattern.test(k) && typeof data[k] === 'number');
      return key ? data[key] : null;
    };
    const delivered = pick(/^(success|succeeded|sent|delivered)(Count|Devices|Notifications|Total)?$|^(devices|notifications)?(Sent|Delivered)(Count)?$|^totalSent$/i);
    const failed = pick(/^(fail|failed|failure)(Count|Devices|Notifications|Total)?$|^totalFailed$/i);
    const message = typeof data['message'] === 'string' ? data['message'] : (typeof body['message'] === 'string' ? body['message'] : '');
    const ok = body['success'] !== false && data['success'] !== false && !(delivered === 0 && (failed || 0) > 0);
    return { ok, message, delivered, failed };
  }

  private parseJson(value: unknown): any {
    if (typeof value !== 'string') return value;
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }
}
