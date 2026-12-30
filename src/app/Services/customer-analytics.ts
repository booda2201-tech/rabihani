import { auctionArabicName, auctionEnglishName, cleanText } from './bilingual';

export interface Recipient {
  userId: string;
  fullName?: string | null;
  email?: string | null;
  phoneNumber?: string | null;
  role?: string | null;
  deviceCount?: number | null;
}

export interface LedgerEntry {
  id: number;
  userId: string;
  points: number;
  balanceAfter: number;
  transactionType: number;
  sourceType: number;
  description?: string | null;
  createdAt: string;
  companyId?: number | null;
  auctionRoomId?: number | null;
  bidId?: number | null;
  invoiceClaimId?: number | null;
  rewardTokenId?: number | null;
  userQrCodeId?: number | null;
}

export type ActivityKind = 'signup' | 'bid' | 'win' | 'earn' | 'transfer' | 'refund' | 'other';

export interface Activity {
  kind: ActivityKind;
  at: number;
  userId: string;
  customer: string;
  text: string;
  points: number | null;
}

export interface Participation {
  roomId: number;
  bids: number;
  points: number;
  firstAt: number;
  lastAt: number;
  won: boolean;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  initials: string;
  search: string;
  devices: number;
  balance: number | null;
  joinedAt: number | null;
  participations: Participation[];
  bids: number;
  pointsBid: number;
  wins: number;
  liveRooms: number;
  endedRooms: number;
  lastBidAt: number | null;
  earned: number;
  earnCount: number;
  companyIds: Set<number>;
  lastActiveAt: number | null;
  activity: Activity[];
}

export interface AuctionStat {
  id: number;
  name: string;
  nameEn: string;
  image: string;
  category: string;
  company: string;
  countryId: number | null;
  status: number;
  cancelled: boolean;
  endAt: number | null;
  bids: number;
  points: number;
  participants: Set<string>;
  highest: number | null;
  target: number | null;
}

export interface BidEvent {
  at: number;
  userId: string;
  roomId: number;
  points: number;
}

export interface EarnEvent {
  at: number;
  userId: string;
  companyId: number | null;
  points: number;
}

export interface CustomerAnalytics {
  loadedAt: number;
  customers: Customer[];
  byId: Map<string, Customer>;
  auctions: AuctionStat[];
  auctionById: Map<number, AuctionStat>;
  bids: BidEvent[];
  earnings: EarnEvent[];
  companies: Map<number, string>;
  feed: Activity[];
  staffCount: number;
  activityAvailable: boolean;
  ledgerAvailable: boolean;
  ledgerStart: number | null;
}

export const DAY = 24 * 60 * 60 * 1000;
export const NEW_DAYS = 7;
export const DORMANT_DAYS = 14;

const SOURCE_AUCTION = 3;
const SOURCE_SYSTEM = 6;
const SOURCE_TRANSFER = 8;
const TX_CREDIT = 1;
const TX_OPENING = 5;

/** The points ledger returns UTC timestamps without a zone suffix. */
export function parseTime(value?: string | null): number | null {
  if (!value) return null;
  const zoned = /([zZ]|[+-]\d\d:?\d\d)$/.test(value) ? value : `${value}Z`;
  const time = Date.parse(zoned.replace(/(\.\d{3})\d+/, '$1'));
  return Number.isNaN(time) ? null : time;
}

export function buildAnalytics(input: {
  recipients: Recipient[];
  ledger: LedgerEntry[] | null;
  rooms: any[] | null;
  companies: any[];
}): CustomerAnalytics {
  const byId = new Map<string, Customer>();
  let staffCount = 0;

  for (const r of input.recipients) {
    if (!r?.userId || byId.has(r.userId)) continue;
    if (r.role && r.role.toLowerCase() !== 'user') {
      staffCount++;
      continue;
    }
    const email = cleanText(r.email);
    const phone = cleanText(r.phoneNumber);
    const name = cleanText(r.fullName) || email || phone || 'عميل بدون اسم';
    byId.set(r.userId, {
      id: r.userId, name, email, phone,
      initials: name.split(' ').slice(0, 2).map(part => part[0]).join('').toUpperCase(),
      search: `${name} ${email} ${phone}`.toLowerCase(),
      devices: Math.max(0, Number(r.deviceCount) || 0),
      balance: input.ledger ? 0 : null,
      joinedAt: null,
      participations: [], bids: 0, pointsBid: 0, wins: 0, liveRooms: 0, endedRooms: 0,
      lastBidAt: null, earned: 0, earnCount: 0, companyIds: new Set(),
      lastActiveAt: null, activity: [],
    });
  }

  const companies = new Map<number, string>();
  for (const c of input.companies) companies.set(Number(c.id), cleanText(c.nameAr) || cleanText(c.name));

  const auctionById = new Map<number, AuctionStat>();
  const bids: BidEvent[] = [];
  const seenBids = new Set<number>();
  const parts = new Map<string, Map<number, Participation>>();

  const participation = (c: Customer, roomId: number, at: number): Participation => {
    let map = parts.get(c.id);
    if (!map) parts.set(c.id, map = new Map());
    let p = map.get(roomId);
    if (!p) {
      p = { roomId, bids: 0, points: 0, firstAt: at, lastAt: at, won: false };
      map.set(roomId, p);
      c.participations.push(p);
    }
    p.firstAt = Math.min(p.firstAt, at);
    p.lastAt = Math.max(p.lastAt, at);
    return p;
  };

  const log = (c: Customer, kind: ActivityKind, at: number, text: string, points: number | null) => {
    c.activity.push({ kind, at, userId: c.id, customer: c.name, text, points });
    if (kind !== 'signup' && kind !== 'refund' && kind !== 'other') {
      c.lastActiveAt = Math.max(c.lastActiveAt || 0, at);
    }
  };

  const addBid = (c: Customer, roomId: number, at: number, points: number) => {
    const p = participation(c, roomId, at);
    p.bids++;
    p.points += points;
    c.bids++;
    c.pointsBid += points;
    c.lastBidAt = Math.max(c.lastBidAt || 0, at);
    bids.push({ at, userId: c.id, roomId, points });
    const a = auctionById.get(roomId);
    if (a) {
      a.bids++;
      a.points += points;
      a.participants.add(c.id);
    }
    log(c, 'bid', at, `زايد في ${a?.name || 'مزاد'}`, points);
  };

  for (const room of input.rooms || []) {
    const id = Number(room.id);
    const a: AuctionStat = {
      id,
      name: auctionArabicName(room) || `مزاد ${id}`,
      nameEn: auctionEnglishName(room),
      image: room.product?.imageUrl || '',
      category: cleanText(room.product?.categoryNameAr) || cleanText(room.product?.categoryName) || 'بدون قسم',
      company: cleanText(room.companyNameAr) || cleanText(room.companyName),
      countryId: room.countryId ?? null,
      status: Number(room.status),
      cancelled: !!room.isCancelled,
      endAt: parseTime(room.endTime),
      bids: 0, points: 0, participants: new Set(),
      highest: room.currentHighestBid ?? null,
      target: room.limited ?? null,
    };
    auctionById.set(id, a);

    for (const bid of room.bids || []) {
      const c = byId.get(bid.userId);
      const at = parseTime(bid.createdAt);
      if (!c || at === null) continue;
      seenBids.add(Number(bid.id));
      addBid(c, id, at, Number(bid.points) || 0);
    }

    const winner = room.winner?.userId ? byId.get(room.winner.userId) : undefined;
    if (winner) {
      const at = parseTime(room.highestBidAt) || a.endAt || 0;
      const p = participation(winner, id, at);
      p.won = true;
      winner.wins++;
      winner.lastBidAt = Math.max(winner.lastBidAt || 0, at);
      a.participants.add(winner.id);
      log(winner, 'win', at, `فاز في ${a.name}`, room.winner.winningPoints ?? null);
    }
  }

  const earnings: EarnEvent[] = [];
  let ledgerStart: number | null = null;
  const ledger = [...(input.ledger || [])].sort((x, y) => x.id - y.id);

  for (const t of ledger) {
    const at = parseTime(t.createdAt);
    if (at === null) continue;
    if (ledgerStart === null || at < ledgerStart) ledgerStart = at;
    const c = byId.get(t.userId);
    if (!c) continue;
    c.balance = Number(t.balanceAfter) || 0;
    const points = Number(t.points) || 0;

    if (t.sourceType === SOURCE_SYSTEM) {
      if (t.transactionType === TX_CREDIT) {
        c.joinedAt = at;
        log(c, 'signup', at, 'سجّل في التطبيق', points);
      } else if (t.transactionType !== TX_OPENING) {
        log(c, 'other', at, cleanText(t.description) || 'حركة نقاط', points);
      }
    } else if (t.auctionRoomId || t.sourceType === SOURCE_AUCTION) {
      const roomId = Number(t.auctionRoomId) || 0;
      if (points < 0) {
        // Covers bids from rooms that were deleted or missing from the room list.
        if (roomId && !(t.bidId && seenBids.has(Number(t.bidId)))) addBid(c, roomId, at, -points);
      } else {
        if (roomId) participation(c, roomId, at);
        log(c, 'refund', at, cleanText(t.description) || 'استرجاع نقاط', points);
      }
    } else if (t.sourceType === SOURCE_TRANSFER) {
      log(c, 'transfer', at, points >= 0 ? 'استلم تحويل نقاط' : 'حوّل نقاط', points);
    } else if (points > 0 && (t.companyId || t.invoiceClaimId || t.rewardTokenId || t.userQrCodeId)) {
      const companyId = t.companyId ? Number(t.companyId) : null;
      c.earned += points;
      c.earnCount++;
      if (companyId) c.companyIds.add(companyId);
      earnings.push({ at, userId: c.id, companyId, points });
      const company = companyId ? companies.get(companyId) : '';
      log(c, 'earn', at, company ? `جمع نقاط من ${company}` : 'جمع نقاط', points);
    } else {
      log(c, 'other', at, cleanText(t.description) || 'حركة نقاط', points);
    }
  }

  const feed: Activity[] = [];
  const customers = [...byId.values()];
  for (const c of customers) {
    for (const p of c.participations) {
      const a = auctionById.get(p.roomId);
      if (a?.status === 1 && !a.cancelled) c.liveRooms++;
      else if (!a || (a.status === 2 && !a.cancelled)) c.endedRooms++;
      c.lastBidAt = Math.max(c.lastBidAt || 0, p.lastAt);
    }
    c.participations.sort((x, y) => y.lastAt - x.lastAt);
    c.activity.sort((x, y) => y.at - x.at);
    feed.push(...c.activity.slice(0, 10));
  }
  feed.sort((x, y) => y.at - x.at);

  return {
    loadedAt: Date.now(),
    customers, byId,
    auctions: [...auctionById.values()],
    auctionById, bids, earnings, companies,
    feed: feed.slice(0, 40),
    staffCount,
    activityAvailable: input.rooms !== null,
    ledgerAvailable: input.ledger !== null,
    ledgerStart,
  };
}
