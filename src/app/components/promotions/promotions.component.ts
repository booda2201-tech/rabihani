import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PromotionsService, SendNotificationRequest, SentNotification } from '../../Services/promotions.service';
import {
  Activity, ActivityKind, AuctionStat, Customer, CustomerAnalytics, DAY, DORMANT_DAYS, NEW_DAYS
} from '../../Services/customer-analytics';
import { ModernSelectComponent, ModernSelectOption } from '../modern-select/modern-select.component';

type Tab = 'overview' | 'customers' | 'history';
type SegmentId = 'all' | 'never' | 'ready' | 'participants' | 'once' | 'live' | 'repeat' | 'winners' | 'noWin' | 'dormant' | 'new' | 'earners';
type SortKey = 'recent' | 'joined' | 'balance' | 'rooms' | 'bids' | 'wins' | 'earned' | 'name';
type Metric = 'signups' | 'bids' | 'earnings';
type Target = 'none' | 'room' | 'link';

interface Segment {
  id: SegmentId;
  label: string;
  hint: string;
  icon: string;
  color: string;
  needs?: 'activity' | 'ledger' | 'both';
  template?: string;
  test: (c: Customer, now: number) => boolean;
}

interface Template {
  id: string;
  label: string;
  icon: string;
  title: string;
  body: string;
  titleEn: string;
  bodyEn: string;
}

interface Kpi { label: string; value: string; sub: string; icon: string; color: string; segment?: SegmentId; }
interface Bar { label: string; value: number; pct: number; note: string; color?: string; segment?: SegmentId; }
interface ChartPoint { x: number; y: number; label: string; value: number; }
interface RankedAuction { auction: AuctionStat; people: number; pct: number; progress: number | null; }

interface Composer {
  audience: string;
  template: string;
  title: string;
  body: string;
  titleEn: string;
  bodyEn: string;
  target: Target;
  roomId: number | null;
  link: string;
}

const SEGMENTS: Segment[] = [
  { id: 'all', label: 'كل العملاء', hint: 'جميع العملاء المسجلين في التطبيق', icon: 'bi-people-fill', color: '#3b82f6', template: 'update', test: () => true },
  { id: 'never', label: 'لم يشاركوا في أي مزاد', hint: 'سجّلوا ولم يزايدوا ولو مرة', icon: 'bi-person-dash-fill', color: '#f59e0b', needs: 'activity', template: 'first', test: c => !c.participations.length },
  { id: 'ready', label: 'جمعوا نقاط ولم يزايدوا', hint: 'كسبوا نقاط من الشركات ولم يدخلوا مزاداً', icon: 'bi-lightning-charge-fill', color: '#f97316', needs: 'both', template: 'points', test: c => !c.participations.length && c.earned > 0 },
  { id: 'participants', label: 'المشاركون في المزادات', hint: 'زايدوا مرة واحدة على الأقل', icon: 'bi-hammer', color: '#10b981', needs: 'activity', template: 'newAuction', test: c => c.participations.length > 0 },
  { id: 'once', label: 'شاركوا مرة واحدة', hint: 'شاركوا في مزاد واحد فقط', icon: 'bi-1-circle-fill', color: '#60a5fa', needs: 'activity', template: 'newAuction', test: c => c.participations.length === 1 },
  { id: 'live', label: 'في مزاد مباشر الآن', hint: 'لديهم مزايدة في مزاد جارٍ', icon: 'bi-broadcast', color: '#ef4444', needs: 'activity', template: 'ending', test: c => c.liveRooms > 0 },
  { id: 'repeat', label: 'مشاركون متكررون', hint: 'شاركوا في مزادين أو أكثر', icon: 'bi-arrow-repeat', color: '#06b6d4', needs: 'activity', template: 'newAuction', test: c => c.participations.length > 1 },
  { id: 'winners', label: 'الفائزون', hint: 'فازوا بمزاد واحد على الأقل', icon: 'bi-trophy-fill', color: '#eab308', needs: 'activity', template: 'newAuction', test: c => c.wins > 0 },
  { id: 'noWin', label: 'شاركوا ولم يفوزوا', hint: 'انتهى مزاد شاركوا فيه دون فوز', icon: 'bi-flag-fill', color: '#a855f7', needs: 'activity', template: 'retry', test: c => c.endedRooms > 0 && !c.wins },
  { id: 'dormant', label: 'توقفوا عن المزايدة', hint: `آخر مزايدة منذ أكثر من ${DORMANT_DAYS} يوماً`, icon: 'bi-moon-stars-fill', color: '#64748b', needs: 'activity', template: 'comeback', test: (c, now) => !!c.lastBidAt && now - c.lastBidAt > DORMANT_DAYS * DAY },
  { id: 'new', label: 'عملاء جدد', hint: `سجّلوا خلال آخر ${NEW_DAYS} أيام`, icon: 'bi-person-plus-fill', color: '#22d3ee', needs: 'ledger', template: 'welcome', test: (c, now) => !!c.joinedAt && now - c.joinedAt <= NEW_DAYS * DAY },
  { id: 'earners', label: 'جمعوا نقاط من الشركات', hint: 'كسبوا نقاط من فواتير أو مسح QR', icon: 'bi-shop', color: '#ec4899', needs: 'ledger', template: 'points', test: c => c.earned > 0 },
];

const TEMPLATES: Template[] = [
  { id: 'update', label: 'تحديث التطبيق', icon: 'bi-arrow-repeat', title: 'تحديث جديد لتطبيق ربحني', body: 'نزل تحديث جديد للتطبيق بمزايا وتحسينات جديدة. حدّث التطبيق الآن واستمتع بتجربة أفضل.', titleEn: 'A new Rabahni update is here', bodyEn: 'A new version of the app is available with new features and improvements. Update now for a better experience.' },
  { id: 'first', label: 'أول مزايدة', icon: 'bi-hammer', title: 'ابدأ أول مزايدة لك', body: 'نقاطك جاهزة والمزادات مستنياك. ادخل التطبيق وشارك في أول مزاد لك الآن.', titleEn: 'Place your first bid', bodyEn: 'Your points are ready and auctions are waiting. Open the app and join your first auction now.' },
  { id: 'points', label: 'استخدم نقاطك', icon: 'bi-coin', title: 'نقاطك مستنياك', body: 'جمعت نقاط من مشترياتك، حان وقت استخدامها. ادخل المزادات وزايد على جائزتك المفضلة.', titleEn: 'Your points are waiting', bodyEn: 'You earned points from your purchases. Now is the time to use them. Join an auction and bid on your favorite prize.' },
  { id: 'newAuction', label: 'مزاد جديد', icon: 'bi-stars', title: 'مزاد جديد بدأ الآن', body: 'مزاد جديد متاح على ربحني. ادخل وشارك قبل ما يفوتك.', titleEn: 'A new auction just started', bodyEn: 'A new auction is live on Rabahni. Join now before you miss it.' },
  { id: 'ending', label: 'مزاد ينتهي قريباً', icon: 'bi-hourglass-split', title: 'المزاد قرب ينتهي', body: 'الوقت بيخلص! تابع مزايدتك وحافظ على فرصتك في الفوز.', titleEn: 'The auction is ending soon', bodyEn: 'Time is running out! Check your bid and keep your chance to win.' },
  { id: 'retry', label: 'فرصة جديدة', icon: 'bi-flag', title: 'فرصتك الجاية أقرب', body: 'مزادات جديدة مستنياك. جرّب حظك مرة ثانية، يمكن الفوز الجاي يكون لك.', titleEn: 'Your next chance is close', bodyEn: 'New auctions are waiting for you. Try again, your next win could be here.' },
  { id: 'comeback', label: 'استرجاع العملاء', icon: 'bi-heart', title: 'وحشتنا في ربحني', body: 'في مزادات وجوائز جديدة نزلت. ارجع وشارك معنا من جديد.', titleEn: 'We miss you at Rabahni', bodyEn: 'New auctions and prizes are live. Come back and join us again.' },
  { id: 'welcome', label: 'ترحيب', icon: 'bi-emoji-smile', title: 'أهلاً بك في ربحني', body: 'سعداء بانضمامك. اجمع النقاط من مشترياتك وشارك في المزادات واربح جوائز.', titleEn: 'Welcome to Rabahni', bodyEn: 'We are glad you joined. Earn points from your purchases, join auctions, and win prizes.' },
];

const ACTIVITY_ICONS: Record<ActivityKind, string> = {
  signup: 'bi-person-plus', bid: 'bi-hammer', win: 'bi-trophy', earn: 'bi-coin',
  transfer: 'bi-arrow-left-right', refund: 'bi-arrow-counterclockwise', other: 'bi-dot',
};

const WEEKDAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const PAGE_SIZE = 15;
const PICK_PAGE = 40;
const CHART_W = 720;
const CHART_H = 200;

@Component({
  selector: 'app-promotions',
  standalone: true,
  imports: [CommonModule, FormsModule, ModernSelectComponent],
  templateUrl: './promotions.component.html',
  styleUrls: ['./promotions.component.scss']
})
export class PromotionsComponent implements OnInit, OnDestroy {
  readonly templates = TEMPLATES;
  readonly ranges = [7, 14, 30, 90];
  readonly chartW = CHART_W;
  readonly chartH = CHART_H;
  readonly titleMax = 80;
  readonly bodyMax = 300;
  readonly sortOptions: ModernSelectOption[] = [
    { value: 'recent', label: 'آخر نشاط' },
    { value: 'joined', label: 'الأحدث تسجيلاً' },
    { value: 'balance', label: 'الأعلى رصيداً' },
    { value: 'rooms', label: 'الأكثر مشاركة' },
    { value: 'bids', label: 'الأكثر مزايدات' },
    { value: 'wins', label: 'الأكثر فوزاً' },
    { value: 'earned', label: 'الأكثر جمعاً للنقاط' },
    { value: 'name', label: 'الاسم' },
  ];
  readonly deviceOptions: ModernSelectOption[] = [
    { value: 'any', label: 'كل حالات الإشعارات' },
    { value: 'on', label: 'تصلهم الإشعارات' },
    { value: 'off', label: 'لا تصلهم الإشعارات' },
  ];

  data: CustomerAnalytics | null = null;
  loading = true;
  loadError = '';
  tab: Tab = 'overview';
  country: any = this.readCountry();

  segments: Segment[] = [];
  segmentCounts: Record<string, number> = {};
  segmentReach: Record<string, number> = {};
  kpis: Kpi[] = [];
  donut: Bar[] = [];
  donutGradient = '';
  participationRate = 0;
  funnel: Bar[] = [];
  balances: Bar[] = [];
  frequency: Bar[] = [];
  hours: Bar[] = [];
  weekdays: Bar[] = [];
  peakHour = '';
  peakDay = '';
  topAuctions: RankedAuction[] = [];
  categories: Bar[] = [];
  companyBars: Bar[] = [];
  topCustomers: Customer[] = [];
  feed: Activity[] = [];
  auctionSummary = { live: 0, withBids: 0, total: 0, avgBidders: 0, avgBids: 0 };

  metrics: { id: Metric; label: string; unit: string }[] = [];
  metric: Metric = 'signups';
  range = 14;
  chart = { line: '', area: '', points: [] as ChartPoint[], total: 0, max: 0, ticks: [] as { y: number; v: number }[], labels: [] as ChartPoint[] };
  hover: ChartPoint | null = null;

  segment: SegmentId = 'all';
  query = '';
  deviceFilter = 'any';
  companyFilter: number | null = null;
  sort: SortKey = 'recent';
  page = 1;
  filtered: Customer[] = [];
  rows: Customer[] = [];
  selected = new Set<string>();
  companyOptions: ModernSelectOption[] = [];
  detail: Customer | null = null;

  composerOpen = false;
  confirming = false;
  sending = false;
  sendError = '';
  form: Composer = this.emptyForm();
  audienceOptions: ModernSelectOption[] = [];
  customAudience: { label: string; customers: Customer[] } | null = null;
  picked = new Set<string>();
  pickQuery = '';
  pickOnlySelected = false;
  pickMatches: Customer[] = [];
  pickLimit = PICK_PAGE;
  private pickPool: Customer[] = [];
  private lastGroup = 'all';
  roomOptions: ModernSelectOption[] = [];
  previewLang: 'ar' | 'en' = 'ar';
  audience: Customer[] = [];
  reachable: Customer[] = [];
  history: SentNotification[] = [];
  toast = '';
  private toastTimer?: ReturnType<typeof setTimeout>;

  private readonly numberFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
  private readonly compactFmt = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
  private readonly dateFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', year: 'numeric' });
  private readonly dayFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short' });
  private readonly timeFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

  constructor(private service: PromotionsService) {}

  ngOnInit(): void {
    this.history = this.service.history();
    void this.load();
  }

  ngOnDestroy(): void {
    clearTimeout(this.toastTimer);
  }

  @HostListener('window:countryChanged')
  onCountryChanged(): void {
    this.country = this.readCountry();
    this.buildAuctionStats();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (document.querySelector('.ms-menu')) return;
    if (this.composerOpen) {
      if (this.confirming && !this.sending) this.confirming = false;
      else this.closeComposer();
    } else {
      this.detail = null;
    }
  }

  get countryName(): string {
    return this.country?.nameAr || this.country?.name || '';
  }

  async load(force = false): Promise<void> {
    this.loading = true;
    this.loadError = '';
    try {
      this.data = await this.service.load(force);
      this.selected = new Set([...this.selected].filter(id => this.data!.byId.has(id)));
      if (this.detail) this.detail = this.data.byId.get(this.detail.id) || null;
      this.build();
    } catch (err: any) {
      console.error('Failed to load customers', err);
      this.loadError = err?.status === 403
        ? 'حسابك لا يملك صلاحية عرض بيانات العملاء.'
        : 'تعذر تحميل بيانات العملاء من الخادم.';
    } finally {
      this.loading = false;
    }
  }

  // ---------- formatting ----------

  num(value: number | null | undefined): string {
    return value === null || value === undefined ? '—' : this.numberFmt.format(value);
  }

  short(value: number | null | undefined): string {
    if (value === null || value === undefined) return '—';
    return Math.abs(value) >= 100000 ? this.compactFmt.format(value) : this.numberFmt.format(value);
  }

  date(value: number | null): string {
    return value ? this.dateFmt.format(value) : '—';
  }

  dateTime(value: number | null): string {
    return value ? this.timeFmt.format(value) : '—';
  }

  ago(value: number | null): string {
    if (!value) return '—';
    const diff = Math.max(0, Date.now() - value);
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return 'الآن';
    if (minutes < 60) return `منذ ${minutes} د`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `منذ ${hours} س`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `منذ ${days} يوم`;
    return this.date(value);
  }

  icon(kind: ActivityKind): string {
    return ACTIVITY_ICONS[kind];
  }

  signed(points: number): string {
    return (points > 0 ? '+' : '') + this.short(points);
  }

  trackCustomer(_: number, c: Customer): string { return c.id; }

  // ---------- analytics ----------

  private build(): void {
    const d = this.data!;
    const now = Date.now();
    const all = d.customers;
    const total = all.length;

    this.segments = SEGMENTS.filter(s =>
      (!s.needs) ||
      (s.needs === 'activity' && d.activityAvailable) ||
      (s.needs === 'ledger' && d.ledgerAvailable) ||
      (s.needs === 'both' && d.activityAvailable && d.ledgerAvailable));
    if (!this.segments.some(s => s.id === this.segment)) this.segment = 'all';

    for (const s of SEGMENTS) {
      const members = all.filter(c => s.test(c, now));
      this.segmentCounts[s.id] = members.length;
      this.segmentReach[s.id] = members.filter(c => c.devices > 0).length;
    }
    const n = (id: SegmentId) => this.segmentCounts[id];
    const pct = (v: number, of = total) => of ? Math.round((v / of) * 100) : 0;
    const reach = this.segmentReach['all'];
    const devices = all.reduce((sum, c) => sum + c.devices, 0);
    this.participationRate = pct(n('participants'));

    const prevWeek = all.filter(c => c.joinedAt && now - c.joinedAt > 7 * DAY && now - c.joinedAt <= 14 * DAY).length;
    const balances = all.map(c => c.balance || 0).sort((a, b) => a - b);
    const median = total ? balances[Math.floor(total / 2)] : 0;
    const activeWeek = all.filter(c => c.lastActiveAt && now - c.lastActiveAt <= 7 * DAY).length;
    const earnedTotal = d.earnings.reduce((sum, e) => sum + e.points, 0);

    const kpis: (Kpi | false)[] = [
      { label: 'إجمالي العملاء', value: this.num(total), sub: `${this.num(activeWeek)} نشط خلال 7 أيام`, icon: 'bi-people-fill', color: '#3b82f6', segment: 'all' },
      { label: 'تصلهم الإشعارات', value: this.num(reach), sub: `${pct(reach)}% من العملاء · ${this.num(devices)} جهاز`, icon: 'bi-bell-fill', color: '#8b5cf6' },
      d.activityAvailable && { label: 'شاركوا في المزادات', value: this.num(n('participants')), sub: `نسبة المشاركة ${this.participationRate}%`, icon: 'bi-hammer', color: '#10b981', segment: 'participants' },
      d.activityAvailable && { label: 'لم يشاركوا أبداً', value: this.num(n('never')), sub: `${this.num(this.segmentReach['never'])} منهم تصلهم الإشعارات`, icon: 'bi-person-dash-fill', color: '#f59e0b', segment: 'never' },
      d.ledgerAvailable && { label: 'عملاء جدد (7 أيام)', value: this.num(n('new')), sub: `${this.num(prevWeek)} في الأسبوع السابق`, icon: 'bi-person-plus-fill', color: '#22d3ee', segment: 'new' },
      d.activityAvailable && { label: 'إجمالي المزايدات', value: this.num(d.bids.length), sub: `${this.short(d.bids.reduce((s, b) => s + b.points, 0))} نقطة تمت المزايدة بها`, icon: 'bi-graph-up-arrow', color: '#f97316' },
      d.activityAvailable && { label: 'الفائزون', value: this.num(n('winners')), sub: `إجمالي مرات الفوز: ${this.num(all.reduce((s, c) => s + c.wins, 0))}`, icon: 'bi-trophy-fill', color: '#eab308', segment: 'winners' },
      d.ledgerAvailable && { label: 'نقاط من الشركات', value: this.short(earnedTotal), sub: `${this.num(n('earners'))} عميل · وسيط الرصيد ${this.short(median)}`, icon: 'bi-coin', color: '#ec4899', segment: 'earners' },
    ];
    this.kpis = kpis.filter((k): k is Kpi => !!k);

    const bar = (label: string, value: number, of: number, color?: string, segment?: SegmentId): Bar =>
      ({ label, value, pct: of ? (value / of) * 100 : 0, note: `${pct(value, of)}%`, color, segment });

    const winners = n('winners');
    this.donut = [
      bar('شاركوا أكثر من مرة', n('repeat'), total, '#10b981', 'repeat'),
      bar('شاركوا مرة واحدة', n('participants') - n('repeat'), total, '#3b82f6', 'once'),
      bar('لم يشاركوا', n('never'), total, '#475569', 'never'),
    ];
    let acc = 0;
    const stops = this.donut.filter(b => b.value).map(b => {
      const from = acc;
      acc += b.pct;
      return `${b.color} ${from}% ${acc}%`;
    });
    this.donutGradient = stops.length ? `conic-gradient(${stops.join(',')})` : '#1f2937';

    this.funnel = [
      bar('سجّلوا في التطبيق', total, total, '#3b82f6', 'all'),
      ...(d.ledgerAvailable ? [bar('جمعوا نقاط من الشركات', n('earners'), total, '#6366f1', 'earners')] : []),
      bar('شاركوا في مزاد', n('participants'), total, '#10b981', 'participants'),
      bar('شاركوا أكثر من مرة', n('repeat'), total, '#06b6d4', 'repeat'),
      bar('فازوا بمزاد', winners, total, '#eab308', 'winners'),
    ];

    const buckets = (defs: [string, (v: number) => boolean][], values: number[], color: string): Bar[] => {
      const counts = defs.map(([, test]) => values.filter(test).length);
      const max = Math.max(1, ...counts);
      return defs.map(([label], i) => ({ label, value: counts[i], pct: (counts[i] / max) * 100, note: `${pct(counts[i], values.length)}%`, color }));
    };
    this.balances = buckets([
      ['أقل من 100', v => v < 100],
      ['100', v => v === 100],
      ['من 101 إلى 250', v => v > 100 && v <= 250],
      ['من 251 إلى 500', v => v > 250 && v <= 500],
      ['من 501 إلى 1,000', v => v > 500 && v <= 1000],
      ['أكثر من 1,000', v => v > 1000],
    ], balances, '#8b5cf6');
    this.frequency = buckets([
      ['مزاد واحد', v => v === 1],
      ['من 2 إلى 3 مزادات', v => v >= 2 && v <= 3],
      ['من 4 إلى 5 مزادات', v => v >= 4 && v <= 5],
      ['أكثر من 5 مزادات', v => v > 5],
    ], all.filter(c => c.participations.length).map(c => c.participations.length), '#10b981');

    const events = [...d.bids.map(b => b.at), ...d.earnings.map(e => e.at)];
    const hourCounts = new Array(24).fill(0);
    const dayCounts = new Array(7).fill(0);
    for (const at of events) {
      const dt = new Date(at);
      hourCounts[dt.getHours()]++;
      dayCounts[(dt.getDay() + 1) % 7]++;
    }
    const columns = (counts: number[], label: (i: number) => string): Bar[] => {
      const max = Math.max(1, ...counts);
      return counts.map((value, i) => ({ label: label(i), value, pct: (value / max) * 100, note: '' }));
    };
    this.hours = columns(hourCounts, i => this.hourLabel(i));
    this.weekdays = columns(dayCounts, i => WEEKDAYS[i]);
    this.peakHour = events.length ? this.hourLabel(hourCounts.indexOf(Math.max(...hourCounts))) : '';
    this.peakDay = events.length ? WEEKDAYS[dayCounts.indexOf(Math.max(...dayCounts))] : '';

    const byCompany = new Map<number, { users: Set<string>; points: number }>();
    for (const e of d.earnings) {
      if (!e.companyId) continue;
      const entry = byCompany.get(e.companyId) || { users: new Set<string>(), points: 0 };
      entry.users.add(e.userId);
      entry.points += e.points;
      byCompany.set(e.companyId, entry);
    }
    const ranked = [...byCompany.entries()].sort((a, b) => b[1].users.size - a[1].users.size);
    const maxCompany = Math.max(1, ...ranked.map(([, v]) => v.users.size));
    this.companyBars = ranked.map(([id, v]) => ({
      label: d.companies.get(id) || `شركة ${id}`, value: v.users.size,
      pct: (v.users.size / maxCompany) * 100, note: `${this.short(v.points)} نقطة`, color: '#ec4899',
    }));
    this.companyOptions = [
      { value: 0, label: 'كل الشركات' },
      ...ranked.map(([id, v]) => ({ value: id, label: d.companies.get(id) || `شركة ${id}`, hint: `${v.users.size} عميل` })),
    ];

    this.topCustomers = all.filter(c => c.participations.length)
      .sort((a, b) => b.participations.length - a.participations.length || b.bids - a.bids)
      .slice(0, 6);
    this.feed = d.feed.filter(a => a.kind !== 'refund' && a.kind !== 'other').slice(0, 6);

    this.metrics = [
      ...(d.ledgerAvailable ? [{ id: 'signups' as Metric, label: 'التسجيلات', unit: 'عميل جديد' }] : []),
      ...(d.activityAvailable ? [{ id: 'bids' as Metric, label: 'المزايدات', unit: 'مزايدة' }] : []),
      ...(d.ledgerAvailable ? [{ id: 'earnings' as Metric, label: 'عمليات جمع النقاط', unit: 'عملية جمع نقاط' }] : []),
    ];
    if (this.metrics.length && !this.metrics.some(m => m.id === this.metric)) this.metric = this.metrics[0].id;

    this.buildChart();
    this.buildAuctionStats();
    this.applyFilters(false);
  }

  private hourLabel(h: number): string {
    return `${h % 12 || 12} ${h < 12 ? 'ص' : 'م'}`;
  }

  private countryAuctions(): AuctionStat[] {
    const id = Number(this.country?.id) || null;
    return (this.data?.auctions || []).filter(a => !id || a.countryId === id);
  }

  private buildAuctionStats(): void {
    if (!this.data) return;
    const auctions = this.countryAuctions();
    const active = auctions.filter(a => a.participants.size);
    const ranked = [...active].sort((a, b) => b.participants.size - a.participants.size || b.bids - a.bids).slice(0, 6);
    const max = Math.max(1, ...ranked.map(a => a.bids));
    this.topAuctions = ranked.map(a => ({
      auction: a, people: a.participants.size, pct: (a.bids / max) * 100,
      progress: a.target && a.highest ? Math.min(100, Math.round((a.highest / a.target) * 100)) : null,
    }));
    this.auctionSummary = {
      live: auctions.filter(a => a.status === 1 && !a.cancelled).length,
      withBids: active.length,
      total: auctions.length,
      avgBidders: active.length ? active.reduce((s, a) => s + a.participants.size, 0) / active.length : 0,
      avgBids: active.length ? active.reduce((s, a) => s + a.bids, 0) / active.length : 0,
    };

    const cats = new Map<string, { bids: number; users: Set<string> }>();
    for (const a of active) {
      const entry = cats.get(a.category) || { bids: 0, users: new Set<string>() };
      entry.bids += a.bids;
      a.participants.forEach(u => entry.users.add(u));
      cats.set(a.category, entry);
    }
    const sorted = [...cats.entries()].sort((a, b) => b[1].bids - a[1].bids).slice(0, 6);
    const maxCat = Math.max(1, ...sorted.map(([, v]) => v.bids));
    this.categories = sorted.map(([label, v]) => ({
      label, value: v.bids, pct: (v.bids / maxCat) * 100, note: `${v.users.size} عميل`, color: '#06b6d4',
    }));

    this.roomOptions = auctions
      .filter(a => a.status !== 2 && !a.cancelled)
      .sort((a, b) => b.status - a.status || (a.endAt || 0) - (b.endAt || 0))
      .map(a => ({
        value: a.id, label: a.name, image: a.image,
        hint: `${a.status === 1 ? 'مباشر' : 'قادم'}${a.company ? ' · ' + a.company : ''}`,
      }));
  }

  setMetric(metric: Metric): void {
    this.metric = metric;
    this.buildChart();
  }

  setRange(range: number): void {
    this.range = range;
    this.buildChart();
  }

  private buildChart(): void {
    const d = this.data!;
    const times = this.metric === 'signups'
      ? d.customers.map(c => c.joinedAt).filter((t): t is number => !!t)
      : this.metric === 'bids' ? d.bids.map(b => b.at) : d.earnings.map(e => e.at);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days: number[] = [];
    const index = new Map<number, number>();
    for (let i = this.range - 1; i >= 0; i--) {
      const day = new Date(today);
      day.setDate(day.getDate() - i);
      index.set(day.getTime(), days.length);
      days.push(day.getTime());
    }
    const counts = new Array(days.length).fill(0);
    for (const t of times) {
      const day = new Date(t);
      day.setHours(0, 0, 0, 0);
      const i = index.get(day.getTime());
      if (i !== undefined) counts[i]++;
    }
    const peak = Math.max(...counts);
    const max = Math.max(4, Math.ceil(peak / 4) * 4);
    const y = (v: number) => CHART_H - (v / max) * (CHART_H - 10);
    const points = counts.map((value, i) => ({
      x: (i / (days.length - 1)) * CHART_W, y: y(value), value, label: this.dayFmt.format(days[i]),
    }));
    let line = `M${points[0].x},${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], mid = (a.x + b.x) / 2;
      line += ` C${mid},${a.y} ${mid},${b.y} ${b.x},${b.y}`;
    }
    const step = Math.max(1, Math.round((days.length - 1) / 5));
    this.chart = {
      line,
      area: `${line} L${CHART_W},${CHART_H} L0,${CHART_H} Z`,
      points,
      total: counts.reduce((s, v) => s + v, 0),
      max,
      ticks: [0, 1, 2, 3, 4].map(i => ({ v: (max / 4) * i, y: y((max / 4) * i) })),
      labels: points.filter((_, i) => (points.length - 1 - i) % step === 0),
    };
    this.hover = null;
  }

  onChartMove(event: PointerEvent): void {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    this.hover = this.chart.points[Math.round(ratio * (this.chart.points.length - 1))] || null;
  }

  get metricLabel(): string {
    return this.metrics.find(m => m.id === this.metric)?.unit || '';
  }

  get chartLimited(): boolean {
    const start = this.data?.ledgerStart;
    return this.metric !== 'bids' && !!start && Date.now() - this.range * DAY < start;
  }

  // ---------- customers ----------

  private members(id: SegmentId): Customer[] {
    const s = SEGMENTS.find(x => x.id === id)!;
    const now = Date.now();
    return (this.data?.customers || []).filter(c => s.test(c, now));
  }

  showSegment(id?: SegmentId): void {
    if (!id) return;
    this.segment = id;
    this.query = '';
    this.deviceFilter = 'any';
    this.companyFilter = null;
    this.selected.clear();
    this.applyFilters();
    this.openTab('customers');
  }

  openTab(tab: Tab): void {
    this.tab = tab;
    document.querySelector('.pa-tabs')?.scrollIntoView({ block: 'nearest' });
  }

  setSegment(id: SegmentId): void {
    this.segment = id;
    this.applyFilters();
  }

  applyFilters(reset = true): void {
    const q = this.query.trim().toLowerCase();
    const list = this.members(this.segment).filter(c =>
      (!q || c.search.includes(q)) &&
      (this.deviceFilter === 'any' || (this.deviceFilter === 'on') === c.devices > 0) &&
      (!this.companyFilter || c.companyIds.has(this.companyFilter)));
    const key: Record<SortKey, (c: Customer) => number> = {
      recent: c => c.lastActiveAt || c.joinedAt || 0,
      joined: c => c.joinedAt || 0,
      balance: c => c.balance || 0,
      rooms: c => c.participations.length * 1e6 + c.bids,
      bids: c => c.bids,
      wins: c => c.wins,
      earned: c => c.earned,
      name: () => 0,
    };
    const k = key[this.sort];
    list.sort((a, b) => k(b) - k(a) || a.name.localeCompare(b.name, 'ar'));
    this.filtered = list;
    this.goTo(reset ? 1 : this.page);
  }

  get pages(): number {
    return Math.max(1, Math.ceil(this.filtered.length / PAGE_SIZE));
  }

  goTo(page: number): void {
    this.page = Math.min(this.pages, Math.max(1, page));
    this.rows = this.filtered.slice((this.page - 1) * PAGE_SIZE, this.page * PAGE_SIZE);
  }

  get hasExtraFilters(): boolean {
    return !!this.query.trim() || this.deviceFilter !== 'any' || !!this.companyFilter;
  }

  clearFilters(): void {
    this.query = '';
    this.deviceFilter = 'any';
    this.companyFilter = null;
    this.applyFilters();
  }

  get allFilteredSelected(): boolean {
    return this.filtered.length > 0 && this.filtered.every(c => this.selected.has(c.id));
  }

  toggle(c: Customer): void {
    if (!this.selected.delete(c.id)) this.selected.add(c.id);
  }

  toggleAll(): void {
    const on = !this.allFilteredSelected;
    this.filtered.forEach(c => on ? this.selected.add(c.id) : this.selected.delete(c.id));
  }

  status(c: Customer): { label: string; tone: string } {
    if (!this.data?.activityAvailable) return { label: '—', tone: 'muted' };
    if (c.wins) return { label: 'فائز', tone: 'gold' };
    if (c.liveRooms) return { label: 'في مزاد الآن', tone: 'green' };
    if (c.lastBidAt && Date.now() - c.lastBidAt > DORMANT_DAYS * DAY) return { label: 'متوقف', tone: 'muted' };
    if (c.participations.length) return { label: 'مشارك', tone: 'blue' };
    return { label: 'لم يشارك', tone: 'amber' };
  }

  auction(id: number): AuctionStat | undefined {
    return this.data?.auctionById.get(id);
  }

  auctionState(a: AuctionStat | undefined): string {
    if (!a) return 'غير متاح';
    if (a.cancelled) return 'ملغي';
    return a.status === 1 ? 'مباشر' : a.status === 2 ? 'منتهي' : 'قادم';
  }

  openCustomer(id: string): void {
    this.detail = this.data?.byId.get(id) || null;
  }

  exportCsv(): void {
    const cell = (v: unknown) => {
      let s = v === null || v === undefined ? '' : String(v);
      if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const iso = (t: number | null) => t ? new Date(t).toISOString().slice(0, 10) : '';
    const header = ['الاسم', 'البريد الإلكتروني', 'الهاتف', 'الأجهزة', 'الرصيد', 'تاريخ التسجيل', 'المزادات', 'المزايدات', 'نقاط المزايدات', 'مرات الفوز', 'نقاط من الشركات', 'آخر مزايدة', 'الحالة'];
    const lines = this.filtered.map(c => [
      c.name, c.email, c.phone, c.devices, c.balance, iso(c.joinedAt), c.participations.length,
      c.bids, c.pointsBid, c.wins, c.earned, iso(c.lastBidAt), this.status(c).label,
    ].map(cell).join(','));
    const blob = new Blob(['\ufeff' + [header.map(cell).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `rabahni-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  // ---------- composer ----------

  private emptyForm(): Composer {
    return { audience: 'all', template: '', title: '', body: '', titleEn: '', bodyEn: '', target: 'none', roomId: null, link: '' };
  }

  compose(segment: SegmentId = 'all'): void {
    this.openComposer(segment, null, SEGMENTS.find(s => s.id === segment)?.template);
  }

  composeSelected(): void {
    const list = [...this.selected].map(id => this.data!.byId.get(id)!).filter(Boolean);
    this.composePicked(list, this.currentSegment?.template);
  }

  private composePicked(list: Customer[], template?: string): void {
    this.openComposer('pick', null, template, list);
  }

  composeFiltered(): void {
    if (!this.hasExtraFilters) {
      this.compose(this.segment);
      return;
    }
    this.openComposer('custom', { label: `نتائج البحث: ${this.currentSegment?.label}`, customers: [...this.filtered] }, this.currentSegment?.template);
  }

  composeOne(c: Customer): void {
    const template = c.participations.length ? 'newAuction' : 'first';
    this.composePicked([c], template);
  }

  composeAuction(a: AuctionStat): void {
    const list = [...a.participants].map(id => this.data!.byId.get(id)!).filter(Boolean);
    this.openComposer('custom', { label: `المشاركون في ${a.name}`, customers: list }, a.status === 1 ? 'ending' : 'newAuction');
    if (this.roomOptions.some(o => o.value === a.id)) {
      this.form.target = 'room';
      this.form.roomId = a.id;
    }
  }

  reuse(entry: SentNotification): void {
    this.openComposer('all', null);
    Object.assign(this.form, { title: entry.title, body: entry.body, titleEn: entry.titleEn, bodyEn: entry.bodyEn });
  }

  get currentSegment(): Segment | undefined {
    return SEGMENTS.find(s => s.id === this.segment);
  }

  private openComposer(audience: string, custom: { label: string; customers: Customer[] } | null, template?: string, picked: Customer[] = []): void {
    this.form = this.emptyForm();
    this.customAudience = custom;
    const groups: ModernSelectOption[] = [
      ...(custom ? [{ value: 'custom', label: custom.label, hint: `${custom.customers.filter(c => c.devices).length} تصلهم الإشعارات`, icon: 'bi-check2-square' }] : []),
      ...this.segments.map(s => ({ value: s.id, label: s.label, hint: `${this.segmentReach[s.id]} من ${this.segmentCounts[s.id]} تصلهم الإشعارات`, icon: s.icon })),
    ];
    this.audienceOptions = [
      groups[0],
      { value: 'pick', label: 'تحديد عملاء معينين', hint: 'ابحث واختر العملاء بنفسك', icon: 'bi-person-check-fill' },
      ...groups.slice(1),
    ];
    this.form.audience = audience;
    this.lastGroup = audience === 'pick' ? 'all' : audience;
    this.picked = new Set(picked.filter(c => c.devices > 0).map(c => c.id));
    this.pickQuery = '';
    this.pickOnlySelected = false;
    this.pickPool = [...(this.data?.customers || [])].sort((a, b) =>
      Number(b.devices > 0) - Number(a.devices > 0) ||
      (b.lastActiveAt || b.joinedAt || 0) - (a.lastActiveAt || a.joinedAt || 0) ||
      a.name.localeCompare(b.name, 'ar'));
    this.filterPicker();
    this.updateAudience();
    if (template) this.applyTemplate(TEMPLATES.find(t => t.id === template)!);
    this.previewLang = 'ar';
    this.confirming = false;
    this.sendError = '';
    this.composerOpen = true;
  }

  updateAudience(): void {
    if (this.isPicking) {
      this.audience = [...this.picked].map(id => this.data!.byId.get(id)!).filter(Boolean);
    } else {
      this.lastGroup = this.form.audience;
      this.audience = this.form.audience === 'custom'
        ? (this.customAudience?.customers || [])
        : this.members(this.form.audience as SegmentId);
    }
    this.reachable = this.audience.filter(c => c.devices > 0);
  }

  // ---------- customer picker ----------

  get isPicking(): boolean {
    return this.form.audience === 'pick';
  }

  setPicking(on: boolean): void {
    this.form.audience = on ? 'pick' : this.lastGroup;
    this.sendError = '';
    this.updateAudience();
  }

  /** Turns the current group into an editable hand-picked list. */
  customizeGroup(): void {
    this.picked = new Set(this.reachable.map(c => c.id));
    this.pickQuery = '';
    this.pickOnlySelected = true;
    this.filterPicker();
    this.setPicking(true);
  }

  filterPicker(): void {
    const q = this.pickQuery.trim().toLowerCase();
    this.pickMatches = this.pickPool.filter(c =>
      (!q || c.search.includes(q)) && (!this.pickOnlySelected || this.picked.has(c.id)));
    this.pickLimit = PICK_PAGE;
  }

  get pickRows(): Customer[] {
    return this.pickMatches.slice(0, this.pickLimit);
  }

  showMorePicks(): void {
    this.pickLimit += PICK_PAGE;
  }

  showPickedOnly(on: boolean): void {
    this.pickOnlySelected = on;
    this.filterPicker();
  }

  togglePick(c: Customer): void {
    if (!c.devices) return;
    if (!this.picked.delete(c.id)) this.picked.add(c.id);
    this.afterPick();
  }

  get pickableCount(): number {
    return this.pickMatches.filter(c => c.devices > 0 && !this.picked.has(c.id)).length;
  }

  pickAllMatches(): void {
    this.pickMatches.forEach(c => { if (c.devices > 0) this.picked.add(c.id); });
    this.afterPick();
  }

  clearPicked(): void {
    this.picked.clear();
    this.pickOnlySelected = false;
    this.afterPick();
  }

  private afterPick(): void {
    if (this.pickOnlySelected) {
      if (!this.picked.size) this.pickOnlySelected = false;
      const limit = this.pickLimit;
      this.filterPicker();
      this.pickLimit = limit;
    }
    this.sendError = '';
    this.updateAudience();
  }

  get audienceLabel(): string {
    if (this.isPicking) {
      const names = this.reachable.slice(0, 3).map(c => c.name).join('، ');
      const rest = this.reachable.length - 3;
      return rest > 0 ? `${names} و${this.num(rest)} آخرين` : names;
    }
    return this.audienceOptions.find(o => o.value === this.form.audience)?.label || '';
  }

  get isBroadcast(): boolean {
    return this.form.audience === 'all';
  }

  applyTemplate(t: Template): void {
    Object.assign(this.form, { template: t.id, title: t.title, body: t.body, titleEn: t.titleEn, bodyEn: t.bodyEn });
    this.sendError = '';
  }

  clearTemplate(): void {
    Object.assign(this.form, { template: '', title: '', body: '', titleEn: '', bodyEn: '' });
  }

  get previewTitle(): string {
    return (this.previewLang === 'en' ? this.form.titleEn : this.form.title).trim() || (this.previewLang === 'en' ? 'Notification title' : 'عنوان الإشعار');
  }

  get previewBody(): string {
    return (this.previewLang === 'en' ? this.form.bodyEn : this.form.body).trim() || (this.previewLang === 'en' ? 'Your message will appear here.' : 'نص الرسالة سيظهر هنا.');
  }

  get targetLabel(): string {
    if (this.form.target === 'room') return this.auction(Number(this.form.roomId))?.name || '';
    if (this.form.target === 'link') return this.form.link.trim();
    return 'فتح التطبيق';
  }

  closeComposer(): void {
    if (this.sending) return;
    this.composerOpen = false;
    this.confirming = false;
  }

  review(): void {
    const f = this.form;
    const en = [f.titleEn.trim(), f.bodyEn.trim()];
    let error = '';
    if (this.isPicking && !this.reachable.length) error = 'اختر عميلاً واحداً على الأقل.';
    else if (!this.reachable.length) error = 'لا يوجد في هذا الجمهور عملاء تصلهم الإشعارات.';
    else if (!f.title.trim() || !f.body.trim()) error = 'اكتب عنوان الإشعار ونص الرسالة بالعربي.';
    else if (!!en[0] !== !!en[1]) error = 'أكمل العنوان والنص بالإنجليزي معاً، أو اتركهما فارغين.';
    else if (f.target === 'room' && !f.roomId) error = 'اختر المزاد الذي سيفتحه الإشعار.';
    else if (f.target === 'link' && !this.validLink(f.link)) error = 'اكتب رابطاً صالحاً يبدأ بـ https://';
    this.sendError = error;
    this.confirming = !error;
    if (!error) this.previewLang = 'ar';
  }

  private validLink(value: string): boolean {
    try {
      const url = new URL(value.trim());
      return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.');
    } catch {
      return false;
    }
  }

  async send(): Promise<void> {
    if (this.sending || !this.confirming || !this.reachable.length) return;
    const f = this.form;
    const request: SendNotificationRequest = {
      title: f.title.trim(),
      body: f.body.trim(),
      sendToAll: this.isBroadcast,
    };
    if (!this.isBroadcast) request.userIds = this.reachable.map(c => c.id);
    if (f.titleEn.trim()) {
      request.titleEn = f.titleEn.trim();
      request.bodyEn = f.bodyEn.trim();
    }
    if (f.target === 'room' && f.roomId) request.roomId = Number(f.roomId);
    if (f.target === 'link') request.link = f.link.trim();

    this.sending = true;
    this.sendError = '';
    try {
      const result = await this.service.send(request);
      if (!result.ok) {
        this.sendError = result.message || 'لم يتمكن الخادم من إرسال الإشعار.';
        this.confirming = false;
        return;
      }
      const count = this.reachable.length;
      this.history = this.service.remember({
        id: `${Date.now()}`, sentAt: Date.now(),
        title: request.title, body: request.body,
        titleEn: request.titleEn || '', bodyEn: request.bodyEn || '',
        audience: this.audienceLabel, recipients: count,
        delivered: result.delivered, failed: result.failed, target: this.targetLabel,
      });
      this.sending = false;
      this.closeComposer();
      this.selected.clear();
      this.showToast(result.failed
        ? `تم إرسال الإشعار، وتعذر الوصول إلى ${this.num(result.failed)}.`
        : `تم إرسال الإشعار إلى ${this.num(count)} عميل.`);
    } catch (err) {
      console.error('Failed to send notification', err);
      this.sendError = this.service.errorMessage(err);
      this.confirming = false;
    } finally {
      this.sending = false;
    }
  }

  private showToast(message: string): void {
    this.toast = message;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast = '', 5000);
  }

  private readCountry(): any {
    try {
      return JSON.parse(localStorage.getItem('selected_country') || 'null');
    } catch {
      return null;
    }
  }
}
