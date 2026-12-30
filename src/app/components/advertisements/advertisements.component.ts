

import {
  Component,
  OnInit,
  AfterViewInit,
  OnDestroy,
  signal,
  computed,
  HostListener,
} from '@angular/core';
import { gsap } from 'gsap';
import { register } from 'swiper/element/bundle';
import { ApiService } from '../../Services/api.service';
import {
  adArabicDescription,
  adArabicTitle,
  adEnglishDescription,
  adEnglishTitle,
} from '../../Services/bilingual';

register();

@Component({
  selector: 'app-advertisements',
  templateUrl: './advertisements.component.html',
  styleUrls: ['./advertisements.component.scss'],
})
export class AdvertisementsComponent
  implements OnInit, AfterViewInit, OnDestroy
{

  constructor(private apiService: ApiService) {}

  private getSavedCountry() {
    const data = localStorage.getItem('selected_country');
    return data
      ? JSON.parse(data)
      : { name: 'مصر', code: 'EG', flag: '🇪🇬', currency: 'ج.م' };
  }

  selectedCountry = signal(this.getSavedCountry());
  showAddModal = false;
newAd = {
  title: '',
  titleAr: '',
  description: '',
  descriptionAr: '',
  imageFile: null as File | null,
  imagePreview: ''
};
  selectedFile: File | null = null;
  isMobile: boolean = false;

  // تعريف الـ Signal كصفوفة فارغة في البداية
  ads = signal<any[]>([]);

  // فلترة الإعلانات القادمة من الـ API
  filteredAds = computed(() => {
    const code = this.selectedCountry().code;
    return this.ads().filter(
      (ad) => ad.countryCode === code || ad.countryCode === 'ALL',
    );
  });

  currentIndex = 0;
  sliderInterval: any;

  ngOnInit() {
    this.checkScreenSize();
    this.loadAds(); // جلب البيانات عند التشغيل

    window.addEventListener('storage', (event) => {
      if (event.key === 'selected_country') this.updateComponentData();
    });

    window.addEventListener('countryChanged', () => this.updateComponentData());
  }
  advertisements: any[] = [];
  // ميثود جلب البيانات من السيرفر
loadAds() {
  this.apiService.getAdvertisements().subscribe({
    next: (data) => {
      const list = Array.isArray(data) ? data : (data?.value || data?.data || []);
      this.advertisements = list;
      this.ads.set(list);
    },
    error: (err) => console.error('Error fetching ads:', err),
  });
}

get visibleAds(): any[] {
  const countryId = this.selectedCountry()?.id;
  if (!countryId) return this.advertisements;
  return this.advertisements.filter((ad) => !ad.countryId || Number(ad.countryId) === Number(countryId));
}

arabicTitle(ad: any): string {
  return adArabicTitle(ad);
}

englishTitle(ad: any): string {
  return adEnglishTitle(ad);
}

arabicDescription(ad: any): string {
  return adArabicDescription(ad);
}

englishDescription(ad: any): string {
  return adEnglishDescription(ad);
}

canSubmitAd(): boolean {
  return !!(this.newAd.imageFile && this.newAd.titleAr.trim() && this.newAd.title.trim());
}

  deleteAd(id: number) {
    if (confirm('هل أنت متأكد من حذف هذا الإعلان؟')) {
      this.apiService.deleteAdvertisement(id).subscribe({
        next: () => {
          this.ads.set(this.ads().filter((ad) => ad.id !== id));
          this.advertisements = this.advertisements.filter((ad) => ad.id !== id);
        },
        error: (err) => console.error('Delete failed:', err),
      });
    }
  }

  updateComponentData() {
    this.selectedCountry.set(this.getSavedCountry());
    this.currentIndex = 0;
    this.loadAds();
  }

  @HostListener('window:resize', ['$event'])
  onResize() {
    this.checkScreenSize();
  }

  checkScreenSize() {
    this.isMobile = window.innerWidth <= 768;
  }

  ngAfterViewInit(): void {
    this.startAutoPlay();
    this.animateContentOnLoad();
  }

  animateContentOnLoad() {
    setTimeout(() => {
      const tl = gsap.timeline();
      tl.from('.hero-slider', {
        y: -50,
        opacity: 0,
        duration: 1,
        ease: 'power3.out',
      }).from('.glass-header', { x: 30, opacity: 0, duration: 0.8 }, '-=0.5');
    }, 500);
  }

  startAutoPlay() {
    this.sliderInterval = setInterval(() => this.moveSlide(1), 5000);
  }

  moveSlide(direction: number) {
    const currentSlides = this.filteredAds();
    if (currentSlides.length <= 1) return;
    this.currentIndex =
      (this.currentIndex + direction + currentSlides.length) %
      currentSlides.length;
  }

  ngOnDestroy(): void {
    if (this.sliderInterval) clearInterval(this.sliderInterval);
  }

  openModal() {
    this.showAddModal = true;
  }
  closeModal() {
    this.showAddModal = false;
  }


  onFileSelected(event: any) {
  const file = event.target.files[0];
  if (file) {
    this.newAd.imageFile = file;
    // للمعاينة في الصفحة
    const reader = new FileReader();
    reader.onload = (e: any) => this.newAd.imagePreview = e.target.result;
    reader.readAsDataURL(file);
  }
}

addNewAdvertisement() {
  if (!this.canSubmitAd() || !this.newAd.imageFile) return;

  const formData = new FormData();
  formData.append('Title', this.newAd.title.trim());
  formData.append('TitleAr', this.newAd.titleAr.trim());
  formData.append('Description', this.newAd.description.trim());
  formData.append('DescriptionAr', this.newAd.descriptionAr.trim());
  formData.append('Image', this.newAd.imageFile);

  const countryId = this.selectedCountry()?.id;
  if (countryId) formData.append('CountryId', String(countryId));

  this.apiService.addAdvertisement(formData).subscribe({
    next: (res) => {
      this.ads.set([...this.ads(), res]);
      this.advertisements = [...this.advertisements, res];
      this.resetNewAdForm();
      this.closeModal();
    },
    error: (err) => {
      console.error('خطأ في الإرسال:', err);
      alert('حدث خطأ أثناء إضافة الإعلان، تأكد من البيانات.');
    }
  });
}

// ميثود مساعدة لتنظيف الفورم
resetNewAdForm() {
  this.newAd = {
    title: '',
    titleAr: '',
    description: '',
    descriptionAr: '',
    imageFile: null,
    imagePreview: ''
  };
}

}
