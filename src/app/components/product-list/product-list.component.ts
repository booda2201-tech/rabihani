
import {
  Component,
  signal,
  HostListener,
  CUSTOM_ELEMENTS_SCHEMA,
  OnInit
} from '@angular/core';
import { gsap } from 'gsap';
import { register } from 'swiper/element/bundle';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../Services/api.service';
import { ChangeDetectorRef } from '@angular/core';
import { ModernSelectComponent } from '../modern-select/modern-select.component';
import { categoryArabicName, hasArabic, productArabicDescription, productArabicName, productEnglishName } from '../../Services/bilingual';

register();

interface Product {
  id: number;
  name: string;
  price: number;
  quantity: number;
  category: string;
  countryCode: string;
  image?: string;
  date?: string;
}

@Component({
  selector: 'app-product-list',
  standalone: true,
  imports: [CommonModule, FormsModule, ModernSelectComponent],
  templateUrl: './product-list.component.html',
  styleUrls: ['./product-list.component.scss'],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class ProductListComponent implements OnInit {
  // --- إعدادات الدول ---
  countries = [
    { name: 'مصر', code: 'EG', flag: '🇪🇬', currency: 'ج.م' },
    { name: 'السعودية', code: 'SA', flag: '🇸🇦', currency: 'ر.س' },
    { name: 'الإمارات', code: 'AE', flag: '🇦🇪', currency: 'د.إ' },
    { name: 'الكويت', code: 'KW', flag: '🇰🇼', currency: 'د.ك' },
    { name: 'قطر', code: 'QA', flag: '🇶🇦', currency: 'ر.ق' },
  ];

  selectedCountry = signal(this.loadCountryFromStorage());

  // --- كائنات المزامنة للمودال ---
newProduct: any = {
    name: '',
    nameAr: '',
    category: { id: 0, name: '' },
    price: null,
    quantity: 1,
    description: '',
    descriptionAr: ''
  };


  currentProduct: any = {
    id: 0,
    name: '',
    nameAr: '',
    price: 0,
    quantity: 0,
    categoryId: 0,
    description: '',
    descriptionAr: '',
    image: ''
  };

  // --- حالات المودال ---
  newProductImage: string = '';
  isAddModalOpen = signal(false);
  isModalOpen = signal(false);
  isAddCategoryModalOpen = signal(false);
  isCountryModalOpen = signal(false);
  newCategoryName: string = '';
  newCategoryNameAr: string = '';
  newCategoryDescription: string = '';
  newCategoryDescriptionAr: string = '';
  selectedFile: File | null = null;
  selectedEditFile: File | null = null;
  categoryImagePreview: string | null = null;
  isEditCategoryModalOpen = signal(false);
  editCategoryData: any = { id: 0, name: '', nameAr: '', description: '', descriptionAr: '' };
  editCategoryFile: File | null = null;
  editCategoryImagePreview: string | null = null;


  // --- مصفوفات البيانات ---
  allProducts: any[] = [];        // كل المنتجات من الـ API
  filteredProducts: any[] = [];   // المنتجات المعروضة بعد الفلترة
  categories: any[] = [];         // الأقسام من الـ API
  categoryStats: any[] = [];      // الأقسام شاملة العد
  inventoryValue: number = 0;     // إجمالي قيمة المخزون

  // --- إعدادات الفلترة ---
  filterSearchTerm: string = '';
  filterCategory: string = 'الكل';
  filterStatus: string = 'الكل';
  filterSortBy: string = 'newest';
  filterDateFrom: string = '';
  filterDateTo: string = '';
  isSortMenuOpen = false;
  sortOptions = [
    { value: 'newest', label: 'الأحدث', hint: 'آخر المنتجات المضافة', icon: 'bi bi-stars', tone: 'tone-new' },
    { value: 'price-high', label: 'الأعلى سعراً', hint: 'من الأغلى إلى الأقل', icon: 'bi bi-graph-up-arrow', tone: 'tone-high' },
    { value: 'price-low', label: 'الأقل سعراً', hint: 'من الأرخص إلى الأغلى', icon: 'bi bi-graph-down-arrow', tone: 'tone-low' },
  ];

  // --- ترقيم الصفحات ---
  pageSize = 8;
  currentPage = 1;

  constructor(private apiService: ApiService,
    private cdr: ChangeDetectorRef
  ) {
    setInterval(() => {
      const data = localStorage.getItem('selected_country');
      if (data) {
        const parsed = JSON.parse(data);
        if (parsed.code !== this.selectedCountry().code) {
          this.selectedCountry.set(parsed);
          this.applyFilters(); // إعادة الفلترة لو الدولة اتغيرت
        }
      }
    }, 500);
  }

  ngOnInit() {
    this.loadProducts();
    this.loadCategories();
  }

  // --- جلب البيانات ---
  loadProducts() {
    this.apiService.getProducts().subscribe({
      next: (data: any) => {
        this.allProducts = data;
        this.applyFilters();
        this.updateCategoryStats();
      },
      error: (err: any) => console.error('Error fetching products:', err)
    });
  }

  loadCategories() {
    this.apiService.getCategories().subscribe({
      next: (data: any) => {
        this.categories = data;
        this.updateCategoryStats();
      },
      error: (err: any) => console.error('Error fetching categories:', err)
    });
  }

applyFilters() {
  if (!this.allProducts) return;

  let list = [...this.allProducts];

  // 1. فلترة الدولة
  const currentCountryCode = this.selectedCountry().code;
  list = list.filter(p => !p.countryCode || p.countryCode === currentCountryCode);

  // 2. فلترة القسم
  if (this.filterCategory !== 'الكل') {
    list = list.filter(p => p.categoryId?.toString() === this.filterCategory);
  }

  // 3. فلترة البحث
  if (this.filterSearchTerm) {
    const term = this.filterSearchTerm.toLowerCase();
    list = list.filter(p =>
      (p.name || '').toLowerCase().includes(term) ||
      (p.nameAr || '').toLowerCase().includes(term)
    );
  }

  // 4. فلترة التاريخ
  if (this.filterDateFrom) {
    list = list.filter(p => p.date && p.date >= this.filterDateFrom);
  }
  if (this.filterDateTo) {
    list = list.filter(p => p.date && p.date <= this.filterDateTo);
  }

  // 5. الترتيب (Sorting)
  if (this.filterSortBy === 'price-high') {
    list.sort((a, b) => (b.price || 0) - (a.price || 0));
  } else if (this.filterSortBy === 'price-low') {
    list.sort((a, b) => (a.price || 0) - (b.price || 0));
  } else if (this.filterSortBy === 'newest') {
    list.sort((a, b) => (b.id || 0) - (a.id || 0));
  }

  this.filteredProducts = list;
  this.currentPage = 1;
  this.calculateInventoryValue();
}

get totalPages(): number {
  return Math.max(1, Math.ceil(this.filteredProducts.length / this.pageSize));
}

get pagedProducts(): any[] {
  const start = (this.currentPage - 1) * this.pageSize;
  return this.filteredProducts.slice(start, start + this.pageSize);
}

get categorySelectOptions() {
  return (this.categories || []).map((cat: any) => ({
    value: cat,
    label: categoryArabicName(cat),
    icon: 'bi-grid'
  }));
}

get editCategorySelectOptions() {
  return (this.categories || []).map((cat: any) => ({
    value: cat.id,
    label: categoryArabicName(cat),
    icon: 'bi-grid'
  }));
}

get currentSortLabel(): string {
  return this.sortOptions.find(o => o.value === this.filterSortBy)?.label || 'الأحدث';
}

toggleSortMenu(event: Event) {
  event.stopPropagation();
  this.isSortMenuOpen = !this.isSortMenuOpen;
}

selectSort(value: string) {
  this.filterSortBy = value;
  this.isSortMenuOpen = false;
  this.applyFilters();
}

get pageStart(): number {
  if (!this.filteredProducts.length) return 0;
  return (this.currentPage - 1) * this.pageSize + 1;
}

get pageEnd(): number {
  return Math.min(this.currentPage * this.pageSize, this.filteredProducts.length);
}

get visiblePages(): (number | string)[] {
  const total = this.totalPages;
  const current = this.currentPage;
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const pages: (number | string)[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push('...');
  for (let i = start; i <= end; i++) pages.push(i);
  if (end < total - 1) pages.push('...');
  pages.push(total);
  return pages;
}

goToPage(page: number | string) {
  if (typeof page !== 'number') return;
  if (page < 1 || page > this.totalPages || page === this.currentPage) return;
  this.currentPage = page;
  this.scrollProductsIntoView();
}

private scrollProductsIntoView() {
  const el = document.querySelector('.data-card');
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}


calculateInventoryValue() {
  this.inventoryValue = this.filteredProducts.reduce((total, product) => {
    const price = Number(product.price) || 0;
    const qty = Number(product.quantity) || 1;
    return total + (price * qty);
  }, 0);
}

// أضف هذا المتغير في بداية الكلاس
readonly SERVER_URL = 'https://api.rabahni.com/';

updateCategoryStats() {
  if (this.categories && this.categories.length > 0) {
    this.categoryStats = this.categories.map((cat: any) => {
      const count = this.allProducts.filter(p =>
        p.categoryId === cat.id || p.categoryName === cat.name
      ).length;

      // 1. الأولوية لمسمى iconUrl القادم من Postman
      let rawPath = cat.iconUrl || cat.icon || cat.iconPath || cat.image;
      let finalImageUrl = '';

      if (rawPath && rawPath !== 'null') {
        // التحقق إذا كان الرابط كاملاً (مثل روابط placeholder في الصورة) أو مساراً نسبياً
        if (rawPath.startsWith('http')) {
          finalImageUrl = rawPath;
        } else {
          const baseUrl = this.SERVER_URL.replace(/\/+$/, '');
          const cleanPath = rawPath.replace(/^\/+/, '');
          finalImageUrl = `${baseUrl}/${cleanPath}`;
        }
      } else {
        finalImageUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(cat.name)}&background=random&size=128`;
      }

      return { ...cat, count, displayImage: finalImageUrl };
    });
    this.cdr.detectChanges();
  }
}

handleImageError(event: any) {
  const fallback = 'https://ui-avatars.com/api/?name=Error&background=333&color=fff';
  if (event.target.src === fallback) {
    event.target.style.display = 'none';
    return;
  }
  event.target.src = fallback;
}

setCategory(cat: any) {
  if (cat === 'الكل') {
    this.filterCategory = 'الكل';
  } else {
    // بنخزن الـ ID ونحوله لنص عشان نضمن إن المقارنة دقيقة
    this.filterCategory = cat.id.toString();
  }

  // نداء الفلترة فوراً
  this.applyFilters();
}

  // --- إدارة المنتجات ---
// تأكد من تحديث دالة الإضافة والتعديل لضمان قراءة البيانات صح
confirmAddProduct() {
  if (!this.newProduct.name || !this.newProduct.nameAr || !this.newProduct.category?.id || !this.newProduct.price) {
    alert('برجاء إدخال اسم المنتج بالعربي والإنجليزي وباقي البيانات الأساسية');
    return;
  }

  // استخدام FormData بدلاً من Object عادي لحل خطأ 415
  const formData = new FormData();
  formData.append('Name', this.newProduct.name);
  formData.append('NameAr', this.newProduct.nameAr);
  formData.append('Price', this.newProduct.price.toString());
  formData.append('Quantity', (this.newProduct.quantity || 1).toString());
  formData.append('CategoryId', this.newProduct.category.id.toString());
  formData.append('Description', this.newProduct.description || '');
  formData.append('DescriptionAr', this.newProduct.descriptionAr || '');
  formData.append('CountryId', this.currentCountryId());
  formData.append('CountryCode', this.selectedCountry().code);

  if (this.selectedFile) {
    formData.append('Image', this.selectedFile);
  }

  this.apiService.addProduct(formData).subscribe({
    next: () => {
      this.loadProducts();
      this.closeAddModal();
      this.resetNewProduct();
    },
    error: (err) => {
      console.error('Add Error:', err);
      alert('فشل الإضافة، راجع بيانات السيرفر');
    }
  });
}

saveProduct() {
  if (!this.currentProduct.id) return;
  if (!this.currentProduct.name || !this.currentProduct.nameAr) {
    alert('برجاء إدخال اسم المنتج بالعربي والإنجليزي');
    return;
  }

  const formData = new FormData();
  // إرسال البيانات الأساسية
  formData.append('Id', this.currentProduct.id.toString());
  formData.append('Name', this.currentProduct.name);
  formData.append('NameAr', this.currentProduct.nameAr || '');
  formData.append('Price', this.currentProduct.price.toString());
  formData.append('CategoryId', this.currentProduct.categoryId.toString());
  formData.append('Description', this.currentProduct.description || '');
  formData.append('DescriptionAr', this.currentProduct.descriptionAr || '');
  formData.append('CountryId', this.currentCountryId());
  formData.append('CountryCode', this.selectedCountry().code);

  // الجزء الخاص بالصورة: نستخدم selectedEditFile الذي يتم تعيينه في onEditImagePicked
  if (this.selectedEditFile) {
    formData.append('Image', this.selectedEditFile);
  }

  this.apiService.updateProduct(this.currentProduct.id, formData).subscribe({
    next: () => {
      this.loadProducts(); // إعادة تحميل القائمة لتظهر الصورة الجديدة
      this.closeModal();
      this.selectedEditFile = null; // تصفير الملف بعد النجاح
      alert('تم التعديل بنجاح');
    },
    error: (err) => {
      console.error('Update Error:', err);
      alert('حدث خطأ أثناء تحديث المنتج');
    }
  });
}


  resetNewProduct() {
    this.newProduct = {
      name: '',
      nameAr: '',
      category: { id: 0, name: '' },
      price: null,
      quantity: 1,
      description: '',
      descriptionAr: ''
    };
    this.newProductImage = '';
  }

  deleteProduct(id: number) {
    if (confirm('هل أنت متأكد من حذف هذا المنتج؟')) {
      this.apiService.deleteProduct(id).subscribe({
        next: () => {
          this.loadProducts();
        },
        error: (err: any) => alert('عذراً، فشل حذف المنتج')
      });
    }
  }

confirmAddCategory() {
  if (!this.newCategoryName || !this.newCategoryNameAr || !this.selectedFile) {
    alert('برجاء اختيار صورة واسم القسم بالعربي والإنجليزي');
    return;
  }

  const formData = new FormData();
  formData.append('Name', this.newCategoryName);
  formData.append('NameAr', this.newCategoryNameAr);
  formData.append('Description', this.newCategoryDescription || '');
  formData.append('DescriptionAr', this.newCategoryDescriptionAr || '');
  // تأكد من مطابقة مسمى "Icon" المطلوب في خطأ الـ API
  formData.append('Icon', this.selectedFile);

  this.apiService.addCategory(formData).subscribe({
    next: (res) => {
      alert('تمت الإضافة بنجاح');
      this.loadCategories(); // لإعادة جلب البيانات وعرض الصورة الجديدة فوراً
      this.isAddCategoryModalOpen.set(false);
      this.resetCategoryForm(); // تصفير النموذج
    },
    error: (err) => {
      console.error('API Error:', err);
      alert('فشل إضافة القسم، تأكد من اختيار ملف صورة صحيح');
    }
  });
}

resetCategoryForm() {
  this.newCategoryName = '';
  this.newCategoryNameAr = '';
  this.newCategoryDescription = '';
  this.newCategoryDescriptionAr = '';
  this.categoryImagePreview = null;
  this.selectedFile = null;
}

onFileSelected(event: any) {
  const file = event.target.files[0];
  if (file) {
    this.selectedFile = file;
  }
}

  private loadCountryFromStorage() {
    const data = localStorage.getItem('selected_country');
    return data ? JSON.parse(data) : this.countries[0];
  }

  selectCountry(country: any) {
    this.selectedCountry.set(country);
    localStorage.setItem('selected_country', JSON.stringify(country));
    this.applyFilters();
  }

  // --- رفع الصور ---
onImagePicked(event: any) {
  const file = event.target.files[0];
  if (file) {
    this.selectedFile = file;
    const reader = new FileReader();
    reader.onload = () => { this.newProductImage = reader.result as string; }; // للعرض فقط
    reader.readAsDataURL(file);
  }
}

onEditImagePicked(event: any) {
  const file = event.target.files[0];
  if (file) {
    this.selectedEditFile = file; // مهم جداً للإرسال
    const reader = new FileReader();
    reader.onload = () => {
      this.currentProduct.image = reader.result as string; // للعرض الفوري
    };
    reader.readAsDataURL(file);
  }
}

  removeImage() {
    this.currentProduct.image = '';
  }

  // --- أيقونات الأقسام ---
  getIconForCategory(cat: string): string {
    const icons: any = {
      إلكترونيات: 'bi-laptop',
      ملابس: 'bi-universal-access',
      'أدوات منزلية': 'bi-house-heart',
      أحذية: 'bi-universal-access-circle',
    };
    return icons[cat] || 'bi-tag';
  }

  // --- التحكم في المودال ---
  openAddModal() { this.isAddModalOpen.set(true); }
  closeAddModal() { this.isAddModalOpen.set(false); }

openEditModal(product: any) {
    const currentName = product.name || '';
    const currentDescription = product.description || '';
    this.currentProduct = {
      ...product,
      name: productEnglishName(product) || (hasArabic(currentName) ? '' : currentName),
      nameAr: product.nameAr || (hasArabic(currentName) ? currentName : ''),
      description: hasArabic(currentDescription) ? (product.descriptionAr ? currentDescription : '') : currentDescription,
      descriptionAr: product.descriptionAr || (hasArabic(currentDescription) ? currentDescription : ''),
      categoryId: product.categoryId || (product.category ? product.category.id : 0)
    };
    this.isModalOpen.set(true);
  }

  closeModal() { this.isModalOpen.set(false); }

  // --- المستمعات (Listeners) ---
  @HostListener('window:storage', ['$event'])
  onStorageChange(event: StorageEvent) {
    if (event.key === 'selected_country' && event.newValue) {
      this.selectedCountry.set(JSON.parse(event.newValue));
      this.applyFilters();
    }
  }

  @HostListener('document:click', ['$event'])
  closeSortMenu(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (!target.closest('.custom-sort')) {
      this.isSortMenuOpen = false;
    }
  }

  lastScrollTop = 0;
  @HostListener('window:scroll', [])
  onWindowScroll() {
    const st = window.pageYOffset || document.documentElement.scrollTop;
    gsap.to('.fixed-menu-btn', {
      y: st > this.lastScrollTop ? 180 : 0,
      duration: 0.3,
    });
    this.lastScrollTop = st <= 0 ? 0 : st;
  }



// 1. دالة حذف القسم
deleteCat(category: any) {
  if (confirm(`هل أنت متأكد من حذف قسم "${category.name}"`)) {
    this.apiService.deleteCategory(category.id).subscribe({
      next: () => {
        alert('تم حذف القسم بنجاح');
        this.loadCategories();
        this.loadProducts();
      },
      error: (err) => {
        console.error(err);
        alert('فشل الحذف. تأكد أن القسم لا يحتوي على منتجات مرتبطة به.');
      }
    });
  }
}

// 2. دالة تعديل القسم
editCat(category: any) {
  this.editCategoryData = {
    ...category,
    nameAr: category.nameAr || (hasArabic(category.name) ? category.name : ''),
    name: hasArabic(category.name) ? (category.nameAr || '') : category.name,
    descriptionAr: category.descriptionAr || (hasArabic(category.description) ? category.description : ''),
    description: hasArabic(category.description) ? (category.descriptionAr || '') : (category.description || '')
  };
  // عرض الصورة الحالية في المعاينة
  this.editCategoryImagePreview = category.displayImage;
  this.editCategoryFile = null;
  this.isEditCategoryModalOpen.set(true);
}

onEditCategoryFileSelected(event: any) {
  const file = event.target.files[0];
  if (file) {
    this.editCategoryFile = file;
    const reader = new FileReader();
    reader.onload = () => {
      this.editCategoryImagePreview = reader.result as string;
    };
    reader.readAsDataURL(file);
  }
}

confirmUpdateCategory() {
  if (!this.editCategoryData.name || !this.editCategoryData.nameAr) {
    alert('اسم القسم بالعربي والإنجليزي مطلوب');
    return;
  }

  const formData = new FormData();
  formData.append('Id', this.editCategoryData.id.toString());
  formData.append('Name', this.editCategoryData.name);
  formData.append('NameAr', this.editCategoryData.nameAr);
  formData.append('Description', this.editCategoryData.description || '');
  formData.append('DescriptionAr', this.editCategoryData.descriptionAr || '');

  // نرسل الملف الجديد فقط إذا قام المستخدم بتغييره
  if (this.editCategoryFile) {
    formData.append('Icon', this.editCategoryFile);
  }

  this.apiService.updateCategory(this.editCategoryData.id, formData).subscribe({
    next: () => {
      alert('تم تحديث القسم بنجاح');
      this.loadCategories();
      this.isEditCategoryModalOpen.set(false);
    },
    error: (err) => {
      console.error(err);
      alert('فشل التحديث، راجع بيانات السيرفر');
    }
  });
}


onCategoryFileSelected(event: any) {
  const file = event.target.files[0];
  if (file) {
    this.selectedFile = file;


    const reader = new FileReader();
    reader.onload = () => {
      this.categoryImagePreview = reader.result as string;
    };
    reader.readAsDataURL(file);
  }
}

removeSelectedCategoryImg() {
  this.selectedFile = null;
  this.categoryImagePreview = null;
}

arabicName(product: any): string {
  return productArabicName(product);
}

englishName(product: any): string {
  return productEnglishName(product);
}

arabicDescription(product: any): string {
  return productArabicDescription(product) || 'لا يوجد وصف';
}

arabicCategory(product: any): string {
  return categoryArabicName(product);
}

private currentCountryId(): string {
  try {
    const saved = JSON.parse(localStorage.getItem('selected_country') || '{}');
    if (saved?.id) return String(saved.id);
  } catch {}
  return '3';
}

}
