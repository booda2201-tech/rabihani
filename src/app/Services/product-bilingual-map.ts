export interface BilingualText {
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
}

export const CATEGORY_BILINGUAL: Record<number, BilingualText> = {
  1: { name: 'Electronics', nameAr: 'إلكترونيات', description: 'Electronic devices and accessories', descriptionAr: 'أجهزة وإكسسوارات إلكترونية' },
  2: { name: 'Smartphones', nameAr: 'هواتف ذكية', description: 'Mobiles and tablets', descriptionAr: 'موبايلات وتابلت' },
  3: { name: 'Fashion', nameAr: 'أزياء وملابس', description: 'Men, women, and kids clothing', descriptionAr: 'ملابس رجالي ونسائي وأطفال' },
  4: { name: 'Home & Kitchen', nameAr: 'منزل ومطبخ', description: 'Home and kitchen tools', descriptionAr: 'أدوات منزلية ومطبخية' },
  5: { name: 'Sports & Swimming', nameAr: 'رياضة وسباحة', description: 'Sports equipment and sportswear', descriptionAr: 'معدات رياضية وملابس رياضية' },
  6: { name: 'Watches & Accessories', nameAr: 'ساعات وإكسسوارات', description: 'Watches, glasses, and accessories', descriptionAr: 'ساعات ونظارات وإكسسوارات' },
  7: { name: 'Books & Media', nameAr: 'كتب ووسائط', description: 'Books, music, and movies', descriptionAr: 'كتب وموسيقى وأفلام' },
  8: { name: 'Toys & Hobbies', nameAr: 'ألعاب وهوايات', description: 'Video games and hobbies', descriptionAr: 'ألعاب فيديو وهوايات' },
  9: { name: 'Cars', nameAr: 'سيارات', description: 'Car spare parts and accessories', descriptionAr: 'قطع غيار وإكسسوارات سيارات' },
  10: { name: 'Gifts & Souvenirs', nameAr: 'هدايا وتذكارات', description: 'Gifts, souvenirs, and occasions', descriptionAr: 'هدايا وتذكارات ومناسبات' },
  24: { name: 'Trend', nameAr: 'ترند', description: 'Trending products', descriptionAr: 'منتجات ترند' },
  25: { name: 'Our Companies', nameAr: 'شركاتنا', description: 'Products from our partner companies', descriptionAr: 'منتجات الشركات التابعة لنا' }
};

export const PRODUCT_BILINGUAL: Record<number, BilingualText> = {
  2: phone('Samsung Galaxy A26 5G 128GB', 'سامسونج جالاكسي A26 5G 128 جيجابايت', 'Samsung'),
  3: phone('Samsung Galaxy M55 5G 128GB', 'سامسونج جالاكسي M55 5G 128 جيجابايت', 'Samsung'),
  6: phone('Xiaomi Redmi Note 14 Pro 256GB', 'شاومي ريدمي نوت 14 برو 256 جيجابايت', 'Xiaomi'),
  7: phone('Xiaomi Redmi 14C 128GB', 'شاومي ريدمي 14C 128 جيجابايت', 'Xiaomi'),
  9: phone('OPPO A5 Pro 256GB', 'أوبو A5 برو 256 جيجابايت', 'OPPO'),
  13: phone('realme C75 256GB', 'ريلمي C75 256 جيجابايت', 'realme'),
  24: phone('Honor X8c 256GB', 'هونر X8c 256 جيجابايت', 'Honor'),
  25: phone('Honor X7c 256GB', 'هونر X7c 256 جيجابايت', 'Honor'),
  26: phone('Infinix Note 50 256GB', 'إنفينيكس نوت 50 256 جيجابايت', 'Infinix'),
  27: phone('Infinix Hot 50i 128GB', 'إنفينيكس هوت 50i 128 جيجابايت', 'Infinix'),
  63: phone('Samsung Galaxy A16 128GB', 'سامسونج جالاكسي A16 128 جيجابايت', 'Samsung'),
  64: phone('Samsung Galaxy A36 5G 128GB', 'سامسونج جالاكسي A36 5G 128 جيجابايت', 'Samsung'),
  65: phone('Xiaomi Redmi Note 14 256GB', 'شاومي ريدمي نوت 14 256 جيجابايت', 'Xiaomi'),
  66: phone('OPPO Reno 13F 256GB', 'أوبو رينو 13F 256 جيجابايت', 'OPPO'),

  28: audio('Anker Soundcore K20i', 'أنكر ساوندكور K20i', 'earbuds', 'سماعات أذن'),
  29: audio('Xiaomi Redmi Buds 6 Play', 'شاومي ريدمي بادز 6 بلاي', 'earbuds', 'سماعات أذن'),
  30: audio('Oraimo OTW-330S', 'أورايمو OTW-330S', 'earbuds', 'سماعات أذن'),
  31: audio('Anker Soundcore R50i', 'أنكر ساوندكور R50i', 'earbuds', 'سماعات أذن'),
  32: audio('Philips TAT3559', 'فيليبس TAT3559', 'earbuds', 'سماعات أذن'),
  33: audio('Honor X7 Lite Earbuds', 'سماعات هونر X7 لايت', 'earbuds', 'سماعات أذن'),
  34: audio('Anker Soundcore R50i NC', 'أنكر ساوندكور R50i NC', 'earbuds', 'سماعات أذن'),
  35: audio('JBL Tune 520BT', 'جي بي إل تون 520BT', 'headphones', 'سماعات رأس'),
  36: audio('Sony WH-CH520', 'سوني WH-CH520', 'headphones', 'سماعات رأس'),
  37: audio('JBL GO 4', 'جي بي إل جو 4', 'speaker', 'سماعة'),
  38: audio('Huawei FreeBuds 7i', 'هواوي فري بادز 7i', 'earbuds', 'سماعات أذن'),
  39: audio('Soundcore Liberty 5', 'ساوندكور ليبرتي 5', 'earbuds', 'سماعات أذن'),
  40: audio('Apple AirPods 4', 'أبل إيربودز 4', 'earbuds', 'سماعات أذن'),
  41: audio('Apple AirPods 4 ANC', 'أبل إيربودز 4 ANC', 'earbuds', 'سماعات أذن'),
  42: audio('Apple AirPods Max 2', 'أبل إيربودز ماكس 2', 'headphones', 'سماعات رأس'),

  43: appliance('Fresh Electric Kettle 1.7L', 'غلاية فريش الكهربائية 1.7 لتر', 'electric kettle', 'غلاية كهربائية'),
  44: appliance('Tornado Electric Kettle 1.7L', 'غلاية تورنيدو الكهربائية 1.7 لتر', 'electric kettle', 'غلاية كهربائية'),
  45: appliance('Black+Decker Kettle 1.7L', 'غلاية بلاك أند ديكر 1.7 لتر', 'electric kettle', 'غلاية كهربائية'),
  46: appliance('Philips Kettle 1.7L', 'غلاية فيليبس 1.7 لتر', 'electric kettle', 'غلاية كهربائية'),
  47: appliance('Mienta Blender', 'خلاط ميانتا', 'blender', 'خلاط'),
  48: appliance('Fresh Blender', 'خلاط فريش', 'blender', 'خلاط'),
  49: appliance('Moulinex Blender', 'خلاط مولينكس', 'blender', 'خلاط'),
  50: appliance('Braun Hand Blender', 'هاند بلندر براون', 'hand blender', 'هاند بلندر'),
  51: appliance('Fresh Microwave 20L', 'ميكروويف فريش 20 لتر', 'microwave', 'ميكروويف'),
  52: appliance('Tornado Microwave 20L', 'ميكروويف تورنيدو 20 لتر', 'microwave', 'ميكروويف'),
  53: appliance('Samsung Microwave 23L', 'ميكروويف سامسونج 23 لتر', 'microwave', 'ميكروويف'),
  54: appliance('Fresh Stand Fan', 'مروحة فريش ستاند', 'stand fan', 'مروحة ستاند'),
  55: appliance('Tornado Stand Fan', 'مروحة تورنيدو ستاند', 'stand fan', 'مروحة ستاند'),
  56: appliance('Fresh Box Fan', 'مروحة فريش بوكس', 'box fan', 'مروحة بوكس'),
  57: appliance('Philips Air Fryer 4.1L', 'قلاية فيليبس الهوائية 4.1 لتر', 'air fryer', 'قلاية هوائية'),
  58: appliance('Philips Air Fryer 6.2L', 'قلاية فيليبس الهوائية 6.2 لتر', 'air fryer', 'قلاية هوائية'),
  59: appliance('Black+Decker Air Fryer', 'قلاية بلاك أند ديكر الهوائية', 'air fryer', 'قلاية هوائية'),
  60: appliance('Fresh Sandwich Maker', 'صانعة ساندويتش فريش', 'sandwich maker', 'صانعة ساندويتش'),
  61: appliance('Tornado Toaster', 'توستر تورنيدو', 'toaster', 'توستر'),
  62: appliance('Black+Decker Coffee Maker', 'ماكينة قهوة بلاك أند ديكر', 'coffee maker', 'ماكينة قهوة'),

  69: company('FORTO | Interior and Exterior Wash', 'فورتو | غسيل داخلي خارجي', 'FORTO interior and exterior car wash service', 'خدمة من شركة فورتو: غسيل داخلي خارجي'),
  70: company('FORTO | Exterior Wash', 'فورتو | غسيل خارجي', 'FORTO exterior car wash service', 'خدمة من شركة فورتو: غسيل خارجي'),
  71: company('FORTO | Interior Wash', 'فورتو | داخلي', 'FORTO interior car wash service', 'خدمة من شركة فورتو: داخلي'),
  72: company('FORTO | Chemical Trunk Wash', 'فورتو | غسيل شنطة كيماوي', 'FORTO chemical trunk wash service', 'خدمة من شركة فورتو: غسيل شنطة كيماوي'),
  73: company('FORTO | Polish', 'فورتو | تلميع بولش', 'FORTO car polish service', 'خدمة من شركة فورتو: تلميع بولش'),
  74: company('FORTO | Chemical Wash', 'فورتو | كيماوي', 'FORTO chemical car wash service', 'خدمة من شركة فورتو: كيماوي'),
  75: company('FORTO | Chemical Roof Wash', 'فورتو | سقف كيماوي', 'FORTO chemical roof wash service', 'خدمة من شركة فورتو: سقف كيماوي'),
  76: company('FORTO | Chemical Seat Wash', 'فورتو | كرسي كيماوي', 'FORTO chemical seat wash service', 'خدمة من شركة فورتو: كرسي كيماوي'),
  77: company('FORTO | Chemical Bench Wash', 'فورتو | كنبة كيماوي', 'FORTO chemical car bench wash service', 'خدمة من شركة فورتو: كنبة كيماوي'),
  78: company('FORTO | Engine Wash', 'فورتو | غسيل موتور', 'FORTO engine wash service', 'خدمة من شركة فورتو: غسيل موتور'),
  79: company('Bubble Hope | Taro Milk Tea', 'بابل هوب | تارو شاي بلبن', 'Taro milk tea with fresh boba pearls', 'شاي حليب التارو مع لآلئ البوبا الطازجة'),
  80: company('Bubble Hope | Mango Colada Boba', 'بابل هوب | مانجو كولادا بوبا', 'Mango and coconut cream with boba', 'كريمة المانجو وجوز الهند مع بوبا'),
  81: company('Bubble Hope | Brown Sugar Milk Tea Boba', 'بابل هوب | شاي حليب السكر البني بوبا', 'Creamy black milk tea with fresh brown sugar boba', 'شاي أسود كريمي ولذيذ مع بوبا السكر البني الطازج'),
  82: company('Bubble Hope | Spanish Latte Boba', 'بابل هوب | لاتيه إسباني بوبا', 'Brown sugar boba with sweet creamy milk', 'بوبا السكر البني والحليب الكريمي الحلو'),
  83: company('Bubble Hope | Chocolate Lava Boba', 'بابل هوب | شوكولاتة لافا بوبا', 'Rich chocolate with boba pearls', 'شوكولاتة غنية مع كرات بوبا'),
  84: company('Bubble Hope | Hawaii Vibes', 'بابل هوب | هاواي فايبس', 'Tropical mojito with fruit flavors', 'موخيتو استوائي مع نكهات الفواكه'),
  85: company('Bubble Hope | Mixed Berries', 'بابل هوب | توت مشكل', 'Fresh berries with mint, lemon, and soda', 'مزيج من التوت الطازج وأوراق النعناع والليمون والصودا'),
  86: company('Bubble Hope | Mango Mojito', 'بابل هوب | مانجو موجيتو', 'Fresh mango mojito', 'موخيتو المانجو الطازج'),
  87: company('Bubble Hope | Cappuccino', 'بابل هوب | كابتشينو', 'Coffee with milk and thick foam', 'القهوة مع الحليب والرغوة الكثيفة'),
  88: company('Bubble Hope | Cafe Latte', 'بابل هوب | قهوة لاتيه', 'Coffee with milk and a smooth taste', 'قهوة مع الحليب ونكهة ناعمة'),
  89: company('Bubble Hope | Iced Latte', 'بابل هوب | لاتيه مثلج', 'Coffee with milk, a smooth taste, and ice', 'قهوة مع الحليب ونكهة ناعمة وثلج'),
  90: company('Bubble Hope | Nutella Fudge', 'بابل هوب | نوتيلا فادج', 'Rich creamy Nutella fudge with premium chocolate and hazelnut', 'فادج نوتيلا غني وكريمي مصنوع من شوكولاتة فاخرة ونكهة بندق كريمية'),
  91: company('Bubble Hope | Blueberry Cheesecake', 'بابل هوب | تشيز كيك بالتوت الأزرق', 'Creamy cheesecake topped with blueberry sauce on a butter biscuit base', 'تشيز كيك كريمي مغطى بصلصة توت أزرق على قاعدة بسكويت بالزبدة'),
  92: company('FORTO | Lux Gel Freshener', 'فورتو | معطر جل لوكس', 'FORTO Areon Gel Black Crystal lux gel freshener', 'معطر جل لوكس من شركة فورتو: Areon Gel Black Crystal'),
  93: company('FORTO | Aroma Diffuser', 'فورتو | فواحة', 'FORTO ultrasonic aroma humidifier diffuser', 'فواحة عطرية Ultrasonic Aroma Humidifier من شركة فورتو'),
  94: company('Al Saeed Tea | Fine Tea 250g', 'شاي الصعيد | شاي ناعم 250 جم', 'Al Saeed fine tea, net weight 250g', 'شاي الصعيد الناعم، الوزن الصافي 250 جم')
};

function phone(name: string, nameAr: string, brand: string): BilingualText {
  return {
    name,
    nameAr,
    description: `${name} smartphone. Brand: ${brand}`,
    descriptionAr: `هاتف ${nameAr}. الماركة: ${brand}`
  };
}

function audio(name: string, nameAr: string, typeEn: string, typeAr: string): BilingualText {
  return {
    name,
    nameAr,
    description: `${name} ${typeEn}`,
    descriptionAr: `${nameAr} ${typeAr}`
  };
}

function appliance(name: string, nameAr: string, typeEn: string, typeAr: string): BilingualText {
  return {
    name,
    nameAr,
    description: `${name} ${typeEn}`,
    descriptionAr: `${nameAr} ${typeAr}`
  };
}

function company(name: string, nameAr: string, description: string, descriptionAr: string): BilingualText {
  return { name, nameAr, description, descriptionAr };
}
