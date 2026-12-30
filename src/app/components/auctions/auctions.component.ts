



import { Component, OnInit, OnDestroy, AfterViewInit, inject, ChangeDetectorRef } from '@angular/core';
import { Subscription } from 'rxjs';
import { DashboardComponent } from '../dashboard/dashboard.component';
import { ApiService } from '../../Services/api.service';
import { CompanyAuctionRenewalService } from '../../Services/company-auction-renewal.service';
import { companyLogoUrl, withCompanyLogo } from '../../Services/company-logo';
import { auctionArabicName, auctionEnglishName } from '../../Services/bilingual';
import Swiper from 'swiper';

@Component({
  selector: 'app-auctions',
  templateUrl: './auctions.component.html',
  styleUrls: ['./auctions.component.scss']
})
export class AuctionsComponent implements OnInit, OnDestroy, AfterViewInit {
  public dashboard = inject(DashboardComponent);
  private apiService = inject(ApiService);
  private renewal = inject(CompanyAuctionRenewalService);
  private cdr = inject(ChangeDetectorRef);
  private renewalSub?: Subscription;

  allAuctions: any[] = [];
  activeAuctionsList: any[] = [];
  upcomingAuctionsList: any[] = [];
  finishedAuctionsList: any[] = [];

  // النشطة: 'all' أو 'bids' أو 'none' (من غير شركة) أو رقم الشركة
  private readonly activeBatch = 8;
  activeLimit = this.activeBatch;
  activeFilter = 'all';
  private activeSwiper?: Swiper;
  private finishedSwiper?: Swiper;

  // المنتهية بتتعرض على دفعات بدل ما تنزل كلها مرة واحدة
  private readonly finishedFirstBatch = 4;
  private readonly finishedNextBatch = 8;
  finishedLimit = this.finishedFirstBatch;
  finishedFilter: 'all' | 'won' | 'noWinner' = 'all';
  private finishedCountryId: number | null = null;

  selectedAuction: any = null;
  companies: any[] = [];
  isModalOpen = false;
  isLoading = false;
  private timerInterval: any;

  ngOnInit() {
    this.loadData();
    this.loadCompanies();
    this.startCountdown();
    this.renewalSub = this.renewal.changed$.subscribe(() => this.loadData());

    this.timerInterval = setInterval(() => {
        this.refreshFiltering();
    }, 1000);
  }

  loadData() {
    this.isLoading = true;
    this.apiService.getAuctionRooms().subscribe({
      next: (data: any) => {
        this.allAuctions = Array.isArray(data) ? data : (data.data || []);
        this.refreshFiltering();
        this.isLoading = false;
      },
      error: (err) => {
        console.error('Error fetching auctions:', err);
        this.isLoading = false;
      }
    });
  }

  // دالة واحدة لفلترة البيانات بدلاً من الـ Getters المتكررة
refreshFiltering() {
  const country = this.dashboard.selectedCountry();
  if (!country || !country.id || !this.allAuctions.length) return;

  const countryId = country.id;
  const now = new Date().getTime(); // الوقت الحالي بالملي ثانية

  if (this.finishedCountryId !== countryId) {
    this.finishedCountryId = countryId;
    this.setFinishedFilter('all');
    this.setActiveFilter('all');
  }

  // 1. المزادات النشطة
  this.activeAuctionsList = this.allAuctions
    .filter(a => {
      const startTime = new Date(a.startTime).getTime();
      const endTime = new Date(a.endTime).getTime();
      const currentPoints = a.currentHighestBid || a.startPoints || 0;
      const targetPoints = a.limited || 0;

      const isStarted = now >= startTime;
      const isNotEnded = now < endTime;
      const isTargetNotReached = targetPoints === 0 || currentPoints < targetPoints;

      return a.countryId === countryId &&
              (a.status === 1 || (a.status === 0 && isStarted)) &&
              isNotEnded &&
              isTargetNotReached; // يختفي من النشطة لو وصل للمستهدف
    })
    .map(a => this.mapToUI(a))
    .sort((a, b) => new Date(a.endTime).getTime() - new Date(b.endTime).getTime() || b.id - a.id); // اللي هيخلص الأول

  // لو آخر مزاد في الفلتر المختار خلص، نرجع للكل
  if (this.activeFilter !== 'all' && !this.activeFiltered.length) this.setActiveFilter('all');

  // 2. المزادات القادمة
  this.upcomingAuctionsList = this.allAuctions
    .filter(a => {
      const startTime = new Date(a.startTime).getTime();
      return a.countryId === countryId && a.status === 0 && now < startTime;
    })
    .map(a => this.mapToUI(a));

  // 3. المزادات المنتهية
  this.finishedAuctionsList = this.allAuctions
    .filter(a => {
      const endTime = new Date(a.endTime).getTime();
      const currentPoints = a.currentHighestBid || a.startPoints || 0;
      const targetPoints = a.limited || 0;

      const isTimeOver = now >= endTime;
      const isTargetReached = targetPoints > 0 && currentPoints >= targetPoints;

      return a.countryId === countryId && (a.status === 2 || isTimeOver || isTargetReached);
    })
    .map(item => ({
      ...this.mapToUI(item),
      finishedAt: this.finishedAt(item, now),
      winner: item.winner ? {
        name: item.winner.userName || 'مستخدم غير معروف',
        avatar: item.winner.userName ? item.winner.userName[0] : 'W',
        winningPoints: item.winner.winningPoints
      } : null
    }))
    .sort((a, b) => b.finishedAt - a.finishedAt || b.id - a.id);

  this.cdr.detectChanges();
}

  // المزاد اللي وصل للمستهدف بيقفل مع آخر مزايدة، مش مع endTime
  private finishedAt(item: any, now: number): number {
    const endTime = new Date(item.endTime).getTime();
    const lastBid = item.highestBidAt ? new Date(item.highestBidAt).getTime() : 0;
    const targetReached = item.limited > 0 && (item.currentHighestBid || 0) >= item.limited;
    if (lastBid && (targetReached || endTime > now)) return Math.min(lastBid, endTime);
    return Math.min(endTime, now);
  }

  get activeTabs(): { key: string; label: string; count: number }[] {
    const companies = new Map<string, { key: string; label: string; count: number }>();
    let withBids = 0;
    let withoutCompany = 0;
    for (const item of this.activeAuctionsList) {
      if (item.currentHighestBid) withBids++;
      if (!item.companyId) {
        withoutCompany++;
        continue;
      }
      const key = String(item.companyId);
      const tab = companies.get(key) || { key, label: this.companyOf(item)?.name || 'شركة', count: 0 };
      tab.count++;
      companies.set(key, tab);
    }
    return [
      { key: 'all', label: 'الكل', count: this.activeAuctionsList.length },
      { key: 'bids', label: 'عليها مزايدات', count: withBids },
      ...[...companies.values()].sort((a, b) => b.count - a.count),
      { key: 'none', label: 'من غير شركة', count: withoutCompany }
    ].filter(tab => tab.key === 'all' || tab.count);
  }

  get activeFiltered(): any[] {
    switch (this.activeFilter) {
      case 'all': return this.activeAuctionsList;
      case 'bids': return this.activeAuctionsList.filter(item => item.currentHighestBid);
      case 'none': return this.activeAuctionsList.filter(item => !item.companyId);
      default: return this.activeAuctionsList.filter(item => String(item.companyId) === this.activeFilter);
    }
  }

  get activeVisible(): any[] {
    return this.activeFiltered.slice(0, this.activeLimit);
  }

  get activeRemaining(): number {
    return Math.max(0, this.activeFiltered.length - this.activeLimit);
  }

  get activeExpanded(): boolean {
    return this.activeLimit > this.activeBatch;
  }

  setActiveFilter(filter: string) {
    this.activeFilter = filter;
    this.activeLimit = this.activeBatch;
    this.activeSwiper?.slideTo(0, 0);
  }

  showMoreActive() {
    this.activeLimit += this.activeBatch;
  }

  showLessActive(section: HTMLElement) {
    this.activeLimit = this.activeBatch;
    this.activeSwiper?.slideTo(0, 0);
    section.scrollIntoView({ block: 'start' });
  }

  get finishedTabs() {
    const won = this.finishedAuctionsList.filter(item => item.winner).length;
    return [
      { key: 'all' as const, label: 'الكل', count: this.finishedAuctionsList.length },
      { key: 'won' as const, label: 'ليها فائز', count: won },
      { key: 'noWinner' as const, label: 'من غير فائز', count: this.finishedAuctionsList.length - won }
    ];
  }

  get finishedFiltered(): any[] {
    if (this.finishedFilter === 'all') return this.finishedAuctionsList;
    return this.finishedAuctionsList.filter(item => !!item.winner === (this.finishedFilter === 'won'));
  }

  get finishedVisible(): any[] {
    return this.finishedFiltered.slice(0, this.finishedLimit);
  }

  get finishedRemaining(): number {
    return Math.max(0, this.finishedFiltered.length - this.finishedLimit);
  }

  get finishedExpanded(): boolean {
    return this.finishedLimit > this.finishedFirstBatch;
  }

  setFinishedFilter(filter: 'all' | 'won' | 'noWinner') {
    this.finishedFilter = filter;
    this.finishedLimit = this.finishedFirstBatch;
    this.finishedSwiper?.slideTo(0, 0);
  }

  showMoreFinished() {
    this.finishedLimit += this.finishedNextBatch;
  }

  showLessFinished(section: HTMLElement) {
    this.finishedLimit = this.finishedFirstBatch;
    this.finishedSwiper?.slideTo(0, 0);
    section.scrollIntoView({ block: 'start' });
  }

  trackByAuctionId(_: number, item: any) {
    return item.id;
  }

  trackByTab(_: number, tab: { key: string }) {
    return tab.key;
  }

  onFileSelected(event: any) {
    const file = event.target.files[0];
    if (file && this.selectedAuction) {
      const reader = new FileReader();
      reader.onload = () => {
        this.selectedAuction.img = reader.result as string;
      };
      reader.readAsDataURL(file);
    }
  }

submitUpdate() {
  if (!this.selectedAuction || !this.selectedAuction.id) return;
  this.isLoading = true;

  const payload = {
    id: this.selectedAuction.id,
    roomName: this.selectedAuction.nameEn || this.selectedAuction.name,
    roomNameAr: this.selectedAuction.nameAr || this.selectedAuction.name,
    productId: this.selectedAuction.productId || this.selectedAuction.product?.id,
    startPoints: Number(this.selectedAuction.startPoints),
    startTime: this.selectedAuction.startTime,
    endTime: this.selectedAuction.endTime,
    limited: Number(this.selectedAuction.targetPoints),
    countryId: this.selectedAuction.countryId,
    companyId: this.selectedAuction.companyId ? Number(this.selectedAuction.companyId) : null
  };

  this.apiService.updateAuctionRoom(this.selectedAuction.id, payload).subscribe({
    next: (res) => {
      this.loadData();
      this.closeModal();
      alert('تم تحديث المزاد بنجاح');
    },
    error: (err) => alert('خطأ في التحديث'),
    complete: () => this.isLoading = false
  });
}

  private mapToUI(item: any) {
    return {
      ...item,
      name: auctionArabicName(item),
      nameEn: auctionEnglishName(item),
      nameAr: auctionArabicName(item),
      officialPrice: item.product?.price || 0,
      img: item.product?.imageUrl || 'assets/images/placeholder.png',
      startPrice: item.startPoints || 0,
      targetPrice: item.limited || 0,
      currentBid: item.currentHighestBid || 0,
      totalPoints: item.currentHighestBid || item.startPoints,
      timeLeft: this.calculateSeconds(item.endTime),
      currency: item.product?.currency || this.dashboard.selectedCountry()?.currency || 'ج.م',
      lastBidder: {
        name: item.highestBidderName || 'لا يوجد مزايد',
        avatar: item.highestBidderName ? item.highestBidderName[0] : '?'
      }
    };
  }

  openEditModal(auction: any, event: Event) {
    event.stopPropagation();
    const formatDate = (dateStr: string) => {
      if (!dateStr) return '';
      const d = new Date(dateStr);
      return d.toLocaleString('sv-SE', { hour12: false }).replace(' ', 'T').substring(0, 16);
    };

    this.selectedAuction = {
      ...auction,
      startTime: formatDate(auction.startTime),
      endTime: formatDate(auction.endTime),
      targetPoints: auction.targetPrice,
      startPoints: auction.startPrice,
      companyId: auction.companyId || null
    };
    this.isModalOpen = true;
    document.body.style.overflow = 'hidden';
  }

  get companySelectOptions() {
    const countryId = this.dashboard.selectedCountry()?.id;
    const inCountry = this.companies.filter(company => !countryId || company.countryId == countryId);
    const list = inCountry.length ? inCountry : this.companies;
    return list.map(company => ({
      value: company.id,
      label: company.name,
      hint: company.tierName || '',
      image: company.imageUrl || '',
      icon: 'bi-building'
    }));
  }

  companyOf(item: any) {
    if (!item?.companyId) return null;
    return this.companies.find(company => String(company.id) === String(item.companyId))
      || { name: item.companyName, imageUrl: companyLogoUrl({ name: item.companyName }) };
  }

  loadCompanies() {
    this.apiService.getCompanies().subscribe(res => {
      this.companies = (Array.isArray(res) ? res : []).map(withCompanyLogo);
      this.cdr.detectChanges();
    });
  }

  closeModal() {
    this.isModalOpen = false;
    this.selectedAuction = null;
    document.body.style.overflow = 'auto';
  }

private calculateSeconds(endTime: string): number {
  if (!endTime) return 0;
  const end = new Date(endTime).getTime();
  const now = new Date().getTime();
  const diff = Math.floor((end - now) / 1000);
  return diff > 0 ? diff : 0;
}

  private startCountdown() {
    // تم دمج التحديث داخل setInterval الموجود في ngOnInit
  }

  getTimeParts(totalSeconds: number) {
    const d = Math.floor(totalSeconds / 86400);
    const h = Math.floor((totalSeconds % 86400) / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return { d, h: h < 10 ? '0'+h : h, m: m < 10 ? '0'+m : m, s: s < 10 ? '0'+s : s };
  }

  ngAfterViewInit() { setTimeout(() => this.initSwipers(), 500); }
  private initSwipers() {
    const config = { slidesPerView: 'auto' as const, spaceBetween: 15, observer: true, observeParents: true };
    this.activeSwiper = new Swiper('.auctions-swiper', config);
    new Swiper('.upcoming-swiper', config);
    this.finishedSwiper = new Swiper('.finished-swiper', config);
    new Swiper('.stats-swiper-mobile', config);
  }

  ngOnDestroy() {
    this.renewalSub?.unsubscribe();
    if (this.timerInterval) clearInterval(this.timerInterval);
  }
}




