import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Observable, catchError, forkJoin, of } from 'rxjs';
import { ApiService } from '../../Services/api.service';
import { DashboardComponent } from '../dashboard/dashboard.component';

interface CountryCard {
  id: number;
  name: string;
  nameAr: string;
  nameEn: string;
  currency: string;
  companies: number | null;
  liveAuctions: number | null;
  totalAuctions: number | null;
}

@Component({
  selector: 'app-countries',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './countries.component.html',
  styleUrls: ['./countries.component.scss']
})
export class CountriesComponent implements OnInit, OnDestroy {
  private apiService = inject(ApiService);
  private dashboard = inject(DashboardComponent, { optional: true });

  countries: CountryCard[] = [];
  isLoading = true;
  loadFailed = false;

  isModalOpen = false;
  isSaving = false;
  formError = '';
  modalMode: 'add' | 'edit' = 'add';
  editingId: number | null = null;
  form = { nameAr: '', nameEn: '', currency: '' };

  ngOnInit() {
    this.loadCountries();
  }

  ngOnDestroy() {
    document.body.style.overflow = 'auto';
  }

  loadCountries() {
    this.isLoading = !this.countries.length;
    this.loadFailed = false;

    // لو الشركات أو المزادات وقعت، الدول تفضل ظاهرة من غير أرقام
    const optional = (request: Observable<any>) => request.pipe(catchError(() => of(null)));

    forkJoin({
      countries: this.apiService.getCountries(),
      companies: optional(this.apiService.getCompanies()),
      auctions: optional(this.apiService.getAuctionRooms())
    }).subscribe({
      next: ({ countries, companies, auctions }) => {
        const companyList = this.toList(companies);
        const auctionList = this.toList(auctions);
        this.countries = countries.map(country => {
          const inCountry = (item: any) => String(item.countryId) === String(country.id);
          const rooms = auctionList?.filter(inCountry);
          return {
            id: country.id,
            name: country.name,
            nameAr: country.nameAr,
            nameEn: country.nameEn,
            currency: country.currency || '',
            companies: companyList ? companyList.filter(inCountry).length : null,
            liveAuctions: rooms ? rooms.filter(room => this.isLive(room)).length : null,
            totalAuctions: rooms ? rooms.length : null
          };
        });
        this.isLoading = false;
      },
      error: (err) => {
        console.error('خطأ في جلب الدول', err);
        this.loadFailed = true;
        this.isLoading = false;
      }
    });
  }

  openModal(mode: 'add' | 'edit', country?: CountryCard) {
    this.modalMode = mode;
    this.editingId = country?.id ?? null;
    this.form = {
      nameAr: country?.nameAr || '',
      nameEn: country?.nameEn || '',
      currency: country?.currency || ''
    };
    this.formError = '';
    this.isModalOpen = true;
    document.body.style.overflow = 'hidden';
  }

  closeModal() {
    if (this.isSaving) return;
    this.isModalOpen = false;
    document.body.style.overflow = 'auto';
  }

  saveCountry() {
    if (this.isSaving) return;

    const payload = {
      name: this.form.nameEn.trim(),
      nameAr: this.form.nameAr.trim(),
      currency: this.form.currency.trim()
    };
    if (!payload.nameAr || !payload.currency) {
      this.formError = 'اكتب الاسم بالعربي والعملة.';
      return;
    }
    const duplicate = this.countries.some(country => country.id !== this.editingId && country.nameAr === payload.nameAr);
    if (duplicate) {
      this.formError = 'الدولة دي موجودة قبل كده.';
      return;
    }

    const request = this.modalMode === 'edit' && this.editingId !== null
      ? this.apiService.updateCountry(this.editingId, payload)
      : this.apiService.addCountry(payload);

    this.formError = '';
    this.isSaving = true;
    request.subscribe({
      next: () => {
        this.isSaving = false;
        this.closeModal();
        this.refresh();
      },
      error: (err) => {
        this.isSaving = false;
        console.error('خطأ في حفظ الدولة', err);
        this.formError = 'الحفظ ما تمّش، راجع البيانات وحاول تاني.';
      }
    });
  }

  deleteCountry(country: CountryCard) {
    const linked = [
      country.companies ? `شركات: ${country.companies}` : '',
      country.totalAuctions ? `مزادات: ${country.totalAuctions}` : ''
    ].filter(Boolean).join('، ');
    const warning = linked ? `\nالدولة دي مربوط بيها ${linked}.` : '';
    if (!confirm(`هل أنت متأكد من حذف دولة "${country.name}"؟${warning}`)) return;

    this.apiService.deleteCountry(country.id).subscribe({
      next: () => this.refresh(),
      error: (err) => {
        console.error('خطأ في حذف الدولة', err);
        alert('الحذف ما تمّش، ممكن تكون الدولة مربوطة بشركات أو مزادات.');
      }
    });
  }

  trackById(_: number, country: CountryCard) {
    return country.id;
  }

  // تحديث الصفحة وقايمة الدول اللي في الهيدر مع بعض
  private refresh() {
    this.loadCountries();
    this.dashboard?.loadCountries();
  }

  private toList(res: any): any[] | null {
    if (!res) return null;
    return Array.isArray(res) ? res : (res.data || []);
  }

  // نفس شروط المزاد المباشر في الصفحة الرئيسية
  private isLive(room: any): boolean {
    const now = Date.now();
    const started = now >= new Date(room.startTime).getTime();
    const points = room.currentHighestBid || room.startPoints || 0;
    return (room.status === 1 || (room.status === 0 && started))
      && now < new Date(room.endTime).getTime()
      && (!room.limited || points < room.limited);
  }
}
