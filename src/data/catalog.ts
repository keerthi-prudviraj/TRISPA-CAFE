import type { Branch, CafeTable, Category, Ingredient, Offer, Product } from '../types/cafe.ts';

export const HERO_IMAGE = '/src/assets/images/hero_trispa_cafe_1797614540917.jpg';
export const IMG_CHAI = '/src/assets/images/cat_irani_chai_1797614541541.jpg';
export const IMG_TIFFINS = '/src/assets/images/cat_south_tiffins_1797614538907.jpg';
export const IMG_CHAAT = '/src/assets/images/cat_street_chaat_1797614542124.jpg';
export const IMG_COFFEE = '/src/assets/images/cat_filter_coffee_1797614542075.jpg';
export const IMG_DESSERTS = '/src/assets/images/cat_desserts_falooda_1797614542586.jpg';

export const INITIAL_BRANCHES: Branch[] = [
  {
    id: 'hyd-jubilee',
    name: 'TRISPA Jubilee Hills',
    city: 'Hyderabad',
    address: 'Road No. 36, Jubilee Hills, Hyderabad, Telangana 500033',
    phone: '+91 40 2355 0198',
    hours: '06:30 AM – 11:30 PM',
    gstNumber: 'CONFIG-GST-HYD-01',
    taxRatePercent: 5,
    active: true,
  },
  {
    id: 'hyd-banjara',
    name: 'TRISPA Banjara Heritage',
    city: 'Hyderabad',
    address: 'Road No. 12, Banjara Hills, Hyderabad, Telangana 500034',
    phone: '+91 40 2331 0421',
    hours: '07:00 AM – 11:00 PM',
    gstNumber: 'CONFIG-GST-HYD-02',
    taxRatePercent: 5,
    active: true,
  },
  {
    id: 'mum-bandra',
    name: 'TRISPA Bandra Courtyard',
    city: 'Mumbai',
    address: 'Pali Hill Lane, Bandra West, Mumbai, Maharashtra 400050',
    phone: '+91 22 2600 8821',
    hours: '07:30 AM – 12:00 AM',
    gstNumber: 'CONFIG-GST-MUM-01',
    taxRatePercent: 5,
    active: true,
  },
];

export const INITIAL_CATEGORIES: Category[] = [
  { id: 'tea-coffee', name: 'Tea & Coffee', nameTe: 'టీ & కాఫీ', nameHi: 'चाय और कॉफी', sortOrder: 1, station: 'Tea & Coffee', image: IMG_CHAI, active: true },
  { id: 'bakery', name: 'Heritage Bakery', nameTe: 'బేకరీ', nameHi: 'बेकरी', sortOrder: 2, station: 'Tea & Coffee', image: IMG_CHAI, active: true },
  { id: 'tiffins', name: 'South Tiffins', nameTe: 'టిఫిన్స్', nameHi: 'साउथ टिफिन', sortOrder: 3, station: 'Tiffins', image: IMG_TIFFINS, active: true },
  { id: 'chaat', name: 'Royal Chaat', nameTe: 'చాట్', nameHi: 'चाट', sortOrder: 4, station: 'Chaat', image: IMG_CHAAT, active: true },
  { id: 'snacks', name: 'Crisp Snacks', nameTe: 'స్నాక్స్', nameHi: 'स्नैक्स', sortOrder: 5, station: 'Snacks', image: IMG_TIFFINS, active: true },
  { id: 'fast-food', name: 'Café Fast Food', nameTe: 'ఫాస్ట్ ఫుడ్', nameHi: 'फास्ट फूड', sortOrder: 6, station: 'Fast Food', image: IMG_CHAAT, active: true },
  { id: 'cold-beverages', name: 'Cold Beverages', nameTe: 'కూల్ డ్రింక్స్', nameHi: 'कोल्ड ड्रिंक्स', sortOrder: 7, station: 'Cold Beverages', image: IMG_COFFEE, active: true },
  { id: 'desserts', name: 'Desserts & Falooda', nameTe: 'డెజర్ట్స్', nameHi: 'डेज़र्ट्स और फालूदा', sortOrder: 8, station: 'Desserts', image: IMG_DESSERTS, active: true },
  { id: 'combos', name: 'Combo Meals', nameTe: 'కాంబో మీల్స్', nameHi: 'कॉम्बो मील्स', sortOrder: 9, station: 'Tiffins', image: IMG_TIFFINS, active: true },
];

export const INITIAL_PRODUCTS: Product[] = [
  { id: 'irani-chai', name: 'Irani Chai', nameTe: 'ఇరానీ చాయ్', nameHi: 'ईरानी चाय', description: 'Slow-reduced creamy Deccani milk tea brewed with Assam dust and green cardamom.', categoryId: 'tea-coffee', station: 'Tea & Coffee', image: IMG_CHAI, price: 45, prepCost: 14, prepTimeMins: 5, available: true, isVeg: true, allergens: ['Dairy'], hsnCode: '2106', featured: true, discountPercent: 0 },
  { id: 'masala-chai', name: 'Masala Chai', nameTe: 'మసాలా చాయ్', nameHi: 'मसाला चाय', description: 'Whole ginger, crushed clove, cinnamon bark, and Assam CTC simmered to perfection.', categoryId: 'tea-coffee', station: 'Tea & Coffee', image: IMG_CHAI, price: 50, prepCost: 15, prepTimeMins: 5, available: true, isVeg: true, allergens: ['Dairy'], hsnCode: '2106', featured: false },
  { id: 'ginger-tea', name: 'Ginger Tea', nameTe: 'అల్లం టీ', nameHi: 'अदरक चाय', description: 'Fresh pounded heirloom ginger infused in brisk morning tea.', categoryId: 'tea-coffee', station: 'Tea & Coffee', image: IMG_CHAI, price: 40, prepCost: 11, prepTimeMins: 4, available: true, isVeg: true, allergens: ['Dairy'], hsnCode: '2106' },
  { id: 'lemon-tea', name: 'Lemon Tea', nameTe: 'లెమన్ టీ', nameHi: 'लेमन टी', description: 'Warm amber black tea brightened with lime juice and raw honey.', categoryId: 'tea-coffee', station: 'Tea & Coffee', image: IMG_CHAI, price: 40, prepCost: 10, prepTimeMins: 4, available: true, isVeg: true, allergens: [], hsnCode: '2106' },
  { id: 'green-tea', name: 'Green Tea', nameTe: 'గ్రీన్ టీ', nameHi: 'ग्रीन टी', description: 'Delicate whole-leaf Himalayan green tea with subtle tulsi notes.', categoryId: 'tea-coffee', station: 'Tea & Coffee', image: IMG_CHAI, price: 55, prepCost: 16, prepTimeMins: 4, available: true, isVeg: true, allergens: [], hsnCode: '0902' },
  { id: 'filter-coffee', name: 'South Indian Filter Coffee', nameTe: 'ఫిల్టర్ కాఫీ', nameHi: 'फ़िल्टर कॉफ़ी', description: 'Freshly dripped Chikmagalur Arabica-chicory decoction served frothed in brass davara.', categoryId: 'tea-coffee', station: 'Tea & Coffee', image: IMG_COFFEE, price: 65, prepCost: 20, prepTimeMins: 6, available: true, isVeg: true, allergens: ['Dairy'], hsnCode: '0901', featured: true },
  { id: 'cappuccino', name: 'Artisanal Cappuccino', nameTe: 'కాపుచినో', nameHi: 'कैपुचिनो', description: 'Double espresso pulled dark with velvety steamed micro-foam.', categoryId: 'tea-coffee', station: 'Tea & Coffee', image: IMG_COFFEE, price: 145, prepCost: 38, prepTimeMins: 6, available: true, isVeg: true, allergens: ['Dairy'], hsnCode: '0901' },
  { id: 'cold-coffee', name: 'TRISPA Cold Coffee', nameTe: 'కోల్డ్ కాఫీ', nameHi: 'कोल्ड कॉफ़ी', description: 'Chilled estate espresso blended with rich milk and jaggery-vanilla syrup.', categoryId: 'cold-beverages', station: 'Cold Beverages', image: IMG_COFFEE, price: 160, prepCost: 42, prepTimeMins: 5, available: true, isVeg: true, allergens: ['Dairy'], hsnCode: '2202', featured: false },
  { id: 'bun-maska', name: 'Toasted Bun Maska', nameTe: 'బన్ మస్కా', nameHi: 'बन मस्का', description: 'Pillow-soft sweet milk bun generously layered with whipped cultured white butter.', categoryId: 'bakery', station: 'Tea & Coffee', image: IMG_CHAI, price: 60, prepCost: 18, prepTimeMins: 4, available: true, isVeg: true, allergens: ['Gluten', 'Dairy'], hsnCode: '1905', featured: true },
  { id: 'osmania-biscuits', name: 'Osmania Biscuits (4 pcs)', nameTe: 'ఉస్మానియా బిస్కెట్లు', nameHi: 'उस्मानिया बिस्कुट', description: 'Classic sweet-and-salty Hyderabadi bakery shortbread baked golden hourly.', categoryId: 'bakery', station: 'Tea & Coffee', image: IMG_CHAI, price: 50, prepCost: 15, prepTimeMins: 2, available: true, isVeg: true, allergens: ['Gluten', 'Dairy'], hsnCode: '1905' },
  { id: 'puff-bakery', name: 'Dilkhush & Veg Puff Platter', nameTe: 'బేకరీ పఫ్స్', nameHi: 'बेकरी पफ प्लेटर', description: 'Flaky pastry puffs filled with spiced potato masala and toasted coconut dilkhush.', categoryId: 'bakery', station: 'Snacks', image: IMG_CHAI, price: 95, prepCost: 30, prepTimeMins: 5, available: true, isVeg: true, allergens: ['Gluten', 'Dairy'], hsnCode: '1905' },
  { id: 'idli-sambar', name: 'Steamed Mallige Idli (3 pcs)', nameTe: 'ఇడ్లీ సాంబార్', nameHi: 'इडली सांबर', description: 'Feather-light rice-lentil idlis served with aromatic sambar and two fresh chutneys.', categoryId: 'tiffins', station: 'Tiffins', image: IMG_TIFFINS, price: 85, prepCost: 24, prepTimeMins: 6, available: true, isVeg: true, allergens: [], hsnCode: '2106' },
  { id: 'ghee-masala-dosa', name: 'Ghee Roast Masala Dosa', nameTe: 'నెయ్యి మసాలా దోశ', nameHi: 'घी रोस्ट मसाला डोसा', description: 'Crisp golden fermented crepe roasted in cultured ghee with tempered potato masala.', categoryId: 'tiffins', station: 'Tiffins', image: IMG_TIFFINS, price: 140, prepCost: 38, prepTimeMins: 10, available: true, isVeg: true, allergens: ['Dairy'], hsnCode: '2106', featured: true },
  { id: 'pesarattu-dosa', name: 'MLA Pesarattu & Upma', nameTe: 'పెసరట్టు ఉప్మా', nameHi: 'पेसरट्टू उपमा', description: 'Whole green moong crepe folded over fragrant rava upma with ginger chutney.', categoryId: 'tiffins', station: 'Tiffins', image: IMG_TIFFINS, price: 150, prepCost: 42, prepTimeMins: 11, available: true, isVeg: true, allergens: ['Gluten'], hsnCode: '2106' },
  { id: 'medu-vada', name: 'Crispy Medu Vada (2 pcs)', nameTe: 'మెదు వడ', nameHi: 'मेदू वड़ा', description: 'Savory urad lentil doughnuts spiced with black pepper and curry leaves.', categoryId: 'tiffins', station: 'Tiffins', image: IMG_TIFFINS, price: 90, prepCost: 26, prepTimeMins: 7, available: true, isVeg: true, allergens: [], hsnCode: '2106' },
  { id: 'poori-bhaji', name: 'Poori Masala (3 pcs)', nameTe: 'పూరీ కూర', nameHi: 'पूरी भाजी', description: 'Puffed golden wheat pooris paired with gently spiced heirloom potato curry.', categoryId: 'tiffins', station: 'Tiffins', image: IMG_TIFFINS, price: 120, prepCost: 34, prepTimeMins: 9, available: true, isVeg: true, allergens: ['Gluten'], hsnCode: '2106' },
  { id: 'ghee-pongal', name: 'Ven Pongal', nameTe: 'వెన్ పొంగల్', nameHi: 'वेन पोंगल', description: 'Comforting rice and yellow moong simmered with cashews, cumin, and black pepper.', categoryId: 'tiffins', station: 'Tiffins', image: IMG_TIFFINS, price: 115, prepCost: 32, prepTimeMins: 8, available: true, isVeg: true, allergens: ['Dairy', 'Tree Nuts'], hsnCode: '2106' },
  { id: 'upma', name: 'Ghee Cashew Upma', nameTe: 'ఉప్మా', nameHi: 'उपमा', description: 'Roasted semolina cooked with green chili, curry leaves, and golden cashews.', categoryId: 'tiffins', station: 'Tiffins', image: IMG_TIFFINS, price: 90, prepCost: 24, prepTimeMins: 7, available: true, isVeg: true, allergens: ['Gluten', 'Dairy', 'Tree Nuts'], hsnCode: '2106' },
  { id: 'punugulu', name: 'Guntur Punugulu', nameTe: 'పునుగులు', nameHi: 'पुनुगुलु', description: 'Crisp bite-sized Andhra fritters served with spicy tomato-peanut chutney.', categoryId: 'snacks', station: 'Snacks', image: IMG_TIFFINS, price: 95, prepCost: 26, prepTimeMins: 8, available: true, isVeg: true, allergens: ['Peanuts'], hsnCode: '2106' },
  { id: 'pani-puri', name: 'Heritage Pani Puri', nameTe: 'పానీ పూరీ', nameHi: 'पानी पूरी', description: 'Eight crisp semolina puris with spiced mint water, sweet tamarind, and chickpea mash.', categoryId: 'chaat', station: 'Chaat', image: IMG_CHAAT, price: 75, prepCost: 20, prepTimeMins: 5, available: true, isVeg: true, allergens: ['Gluten'], hsnCode: '2106' },
  { id: 'dahi-puri', name: 'Royal Dahi Puri', nameTe: 'దహీ పూరీ', nameHi: 'दही पूरी', description: 'Chilled whipped curd, pomegranate rubies, fine sev, and roasted cumin over crisp shells.', categoryId: 'chaat', station: 'Chaat', image: IMG_CHAAT, price: 110, prepCost: 32, prepTimeMins: 6, available: true, isVeg: true, allergens: ['Gluten', 'Dairy'], hsnCode: '2106', featured: true },
  { id: 'bhel-puri', name: 'Bombay Bhel Puri', nameTe: 'భేల్ పూరీ', nameHi: 'भेल पूरी', description: 'Puffed rice tossed with raw mango, crisp papdi, onion, cilantro, and zesty chutneys.', categoryId: 'chaat', station: 'Chaat', image: IMG_CHAAT, price: 90, prepCost: 24, prepTimeMins: 5, available: true, isVeg: true, allergens: ['Gluten', 'Peanuts'], hsnCode: '2106' },
  { id: 'sev-puri', name: 'Crisp Sev Puri', nameTe: 'సేవ్ పూరీ', nameHi: 'सेव पूरी', description: 'Flat crisp puris stacked with spiced potato, trio of chutneys, and golden nylon sev.', categoryId: 'chaat', station: 'Chaat', image: IMG_CHAAT, price: 100, prepCost: 28, prepTimeMins: 6, available: true, isVeg: true, allergens: ['Gluten'], hsnCode: '2106' },
  { id: 'pav-bhaji', name: 'Butter Pav Bhaji', nameTe: 'పావ్ భాజీ', nameHi: 'पाव भाजी', description: 'Slow-mashed vegetable bhaji enriched with Amul butter beside griddled Ladi pav.', categoryId: 'chaat', station: 'Chaat', image: IMG_CHAAT, price: 145, prepCost: 42, prepTimeMins: 10, available: true, isVeg: true, allergens: ['Gluten', 'Dairy'], hsnCode: '2106' },
  { id: 'samosa', name: 'Punjabi Samosa (2 pcs)', nameTe: 'సమోసా', nameHi: 'समोसा', description: 'Crisp flaky pastry pockets filled with roasted coriander potato and green peas.', categoryId: 'snacks', station: 'Snacks', image: IMG_CHAAT, price: 65, prepCost: 18, prepTimeMins: 6, available: true, isVeg: true, allergens: ['Gluten'], hsnCode: '2106' },
  { id: 'mirchi-bajji', name: 'Stuffed Mirchi Bajji', nameTe: 'మిర్చి బజ్జీ', nameHi: 'मिर्ची बज्जी', description: 'Mild green chilies stuffed with tangy ajwain mash, dipped in chickpea batter.', categoryId: 'snacks', station: 'Snacks', image: IMG_TIFFINS, price: 85, prepCost: 24, prepTimeMins: 8, available: true, isVeg: true, allergens: [], hsnCode: '2106' },
  { id: 'pakora', name: 'Monsoon Onion Pakora', nameTe: 'పకోరా', nameHi: 'पकोड़ा', description: 'Crispy shredded onion and curry-leaf fritters paired with mint chutney.', categoryId: 'snacks', station: 'Snacks', image: IMG_TIFFINS, price: 90, prepCost: 22, prepTimeMins: 8, available: true, isVeg: true, allergens: [], hsnCode: '2106' },
  { id: 'paneer-burger', name: 'Tandoori Paneer Burger', nameTe: 'పనీర్ బర్గర్', nameHi: 'तंदूरी पनीर बर्गर', description: 'Char-grilled spiced paneer patty with mint mayo and crisp slaw in brioche bun.', categoryId: 'fast-food', station: 'Fast Food', image: IMG_CHAAT, price: 185, prepCost: 56, prepTimeMins: 12, available: true, isVeg: true, allergens: ['Gluten', 'Dairy'], hsnCode: '2106' },
  { id: 'bombay-sandwich', name: 'Grilled Bombay Club Sandwich', nameTe: 'శాండ్విచ్', nameHi: 'बॉम्बे सैंडविच', description: 'Triple-layered toasted sourdough with green chutney, beetroot, cheese, and masala potato.', categoryId: 'fast-food', station: 'Fast Food', image: IMG_CHAAT, price: 165, prepCost: 48, prepTimeMins: 10, available: true, isVeg: true, allergens: ['Gluten', 'Dairy'], hsnCode: '2106' },
  { id: 'margherita-pizza', name: 'Wood-Style Heritage Pizza', nameTe: 'పిజ్జా', nameHi: 'पिज़्ज़ा', description: 'Hand-stretched crust topped with roasted tomato sauce, fresh basil, and mozzarella.', categoryId: 'fast-food', station: 'Fast Food', image: IMG_CHAAT, price: 295, prepCost: 88, prepTimeMins: 15, available: true, isVeg: true, allergens: ['Gluten', 'Dairy'], hsnCode: '1905' },
  { id: 'french-fries', name: 'Peri-Peri French Fries', nameTe: 'ఫ్రెంచ్ ఫ్రైస్', nameHi: 'फ्रेंच फ्राइज़', description: 'Double-fried golden potato batons dusted with house chili-citrus spice.', categoryId: 'fast-food', station: 'Fast Food', image: IMG_CHAAT, price: 120, prepCost: 30, prepTimeMins: 7, available: true, isVeg: true, allergens: [], hsnCode: '2004' },
  { id: 'fresh-juice', name: 'Cold-Pressed Mosambi Juice', nameTe: 'ఫ్రెష్ జ్యూస్', nameHi: 'फ्रेश जूस', description: 'Pure sweet lime pressed to order with zero added sugar.', categoryId: 'cold-beverages', station: 'Cold Beverages', image: IMG_DESSERTS, price: 110, prepCost: 36, prepTimeMins: 4, available: true, isVeg: true, allergens: [], hsnCode: '2009' },
  { id: 'mango-milkshake', name: 'Alphonso Thick Milkshake', nameTe: 'మిల్క్ షేక్', nameHi: 'मिल्कशेक', description: 'Rich chilled milk blended with Ratnagiri mango pulp and saffron cream.', categoryId: 'cold-beverages', station: 'Cold Beverages', image: IMG_DESSERTS, price: 175, prepCost: 58, prepTimeMins: 5, available: true, isVeg: true, allergens: ['Dairy'], hsnCode: '2202' },
  { id: 'rose-mocktail', name: 'Mint Kokum Sparkler', nameTe: 'మాక్‌టెయిల్', nameHi: 'मॉकटेल', description: 'Refreshing coastal kokum cooler lifted with crushed mint and sparkling soda.', categoryId: 'cold-beverages', station: 'Cold Beverages', image: IMG_DESSERTS, price: 145, prepCost: 36, prepTimeMins: 4, available: true, isVeg: true, allergens: [], hsnCode: '2202' },
  { id: 'royal-falooda', name: 'Royal Rose Falooda', nameTe: 'రాయల్ ఫలూదా', nameHi: 'रॉयल रोज़ फालूदा', description: 'Rose milk layered with vermicelli, sabja seeds, saffron rabri, pistachios, and kulfi.', categoryId: 'desserts', station: 'Desserts', image: IMG_DESSERTS, price: 195, prepCost: 62, prepTimeMins: 6, available: true, isVeg: true, allergens: ['Dairy', 'Tree Nuts'], hsnCode: '2105', featured: true },
  { id: 'kulfi-ice-cream', name: 'Malai Kulfi & Pistachio Scoop', nameTe: 'ఐస్ క్రీమ్', nameHi: 'आइसक्रीम / कुल्फी', description: 'Slow-cooked saffron malai kulfi paired with roasted Iranian pistachio.', categoryId: 'desserts', station: 'Desserts', image: IMG_DESSERTS, price: 135, prepCost: 40, prepTimeMins: 3, available: true, isVeg: true, allergens: ['Dairy', 'Tree Nuts'], hsnCode: '2105' },
  { id: 'gulab-jamun', name: 'Warm Gulab Jamun with Rabri', nameTe: 'గులాబ్ జామూన్', nameHi: 'गुलाब जामुन रबड़ी', description: 'Caramelized khoya dumplings soaked in rose-cardamom syrup over warm rabri.', categoryId: 'desserts', station: 'Desserts', image: IMG_DESSERTS, price: 130, prepCost: 38, prepTimeMins: 5, available: true, isVeg: true, allergens: ['Gluten', 'Dairy', 'Tree Nuts'], hsnCode: '2106' },
  { id: 'combo-chai-morning', name: 'Five Hearts Chai Combo', nameTe: 'చాయ్ కాంబో', nameHi: 'फाइव हार्ट्स चाय कॉम्बो', description: 'Two Irani Chais, warm Bun Maska, and freshly baked Osmania biscuits.', categoryId: 'combos', station: 'Tea & Coffee', image: IMG_CHAI, price: 175, prepCost: 54, prepTimeMins: 6, available: true, isVeg: true, allergens: ['Gluten', 'Dairy'], hsnCode: '2106', discountPercent: 10 },
  { id: 'combo-tiffin-platter', name: 'TRISPA Royal Tiffin Thali', nameTe: 'రాయల్ టిఫిన్ థాలీ', nameHi: 'रॉयल टिफिन थाली', description: 'Mini Ghee Masala Dosa, two Idlis, one Medu Vada, and brass Filter Coffee.', categoryId: 'combos', station: 'Tiffins', image: IMG_TIFFINS, price: 260, prepCost: 78, prepTimeMins: 12, available: true, isVeg: true, allergens: ['Dairy'], hsnCode: '2106', discountPercent: 12 },
];

export const INITIAL_TABLES: CafeTable[] = [
  { id: 'hyd-jubilee-t01', branchId: 'hyd-jubilee', number: '01', capacity: 2, status: 'Available', qrVersion: 1, qrActive: true, section: 'Heritage Hall', updatedAt: new Date().toISOString() },
  { id: 'hyd-jubilee-t02', branchId: 'hyd-jubilee', number: '02', capacity: 4, status: 'Available', qrVersion: 1, qrActive: true, section: 'Heritage Hall', updatedAt: new Date().toISOString() },
  { id: 'hyd-jubilee-t03', branchId: 'hyd-jubilee', number: '03', capacity: 4, status: 'Available', qrVersion: 1, qrActive: true, section: 'Verandah', updatedAt: new Date().toISOString() },
  { id: 'hyd-jubilee-t04', branchId: 'hyd-jubilee', number: '04', capacity: 6, status: 'Reserved', qrVersion: 1, qrActive: true, section: 'Verandah', updatedAt: new Date().toISOString() },
  { id: 'hyd-jubilee-t05', branchId: 'hyd-jubilee', number: '05', capacity: 4, status: 'Available', qrVersion: 1, qrActive: true, section: 'Courtyard', updatedAt: new Date().toISOString() },
  { id: 'hyd-banjara-t01', branchId: 'hyd-banjara', number: '01', capacity: 4, status: 'Available', qrVersion: 1, qrActive: true, section: 'Main Salon', updatedAt: new Date().toISOString() },
  { id: 'hyd-banjara-t02', branchId: 'hyd-banjara', number: '02', capacity: 2, status: 'Available', qrVersion: 1, qrActive: true, section: 'Main Salon', updatedAt: new Date().toISOString() },
  { id: 'mum-bandra-t01', branchId: 'mum-bandra', number: '01', capacity: 4, status: 'Available', qrVersion: 1, qrActive: true, section: 'Pali Terrace', updatedAt: new Date().toISOString() },
  { id: 'mum-bandra-t02', branchId: 'mum-bandra', number: '02', capacity: 6, status: 'Available', qrVersion: 1, qrActive: true, section: 'Pali Terrace', updatedAt: new Date().toISOString() },
];

export const INITIAL_OFFERS: Offer[] = [
  { id: 'offer-welcome10', code: 'TRISPA10', title: '10% off your first table order', discountType: 'percentage', value: 10, minOrderAmount: 200, active: true, expiresAt: '2027-03-31' },
  { id: 'offer-chai50', code: 'CHAI50', title: '₹50 off orders above ₹399', discountType: 'fixed', value: 50, minOrderAmount: 399, active: true, expiresAt: '2027-06-30' },
  { id: 'offer-hyd15', code: 'DECCAN15', title: '15% off Jubilee Hills mornings', discountType: 'percentage', value: 15, minOrderAmount: 300, branchId: 'hyd-jubilee', active: true, expiresAt: '2027-05-31' },
];

export const INITIAL_INGREDIENTS: Ingredient[] = [
  { id: 'ing-milk-hyd', branchId: 'hyd-jubilee', name: 'Full-Cream Buffalo Milk', unit: 'L', currentStock: 64, minThreshold: 20, costPerUnit: 68, supplier: 'Deccan Dairy Co-op', expiryDate: '2026-12-21', updatedAt: new Date().toISOString() },
  { id: 'ing-tea-hyd', branchId: 'hyd-jubilee', name: 'Assam Orthodox Tea Dust', unit: 'kg', currentStock: 8.5, minThreshold: 4, costPerUnit: 460, supplier: 'Jorhat Leaf Estates', expiryDate: '2027-08-01', updatedAt: new Date().toISOString() },
  { id: 'ing-coffee-hyd', branchId: 'hyd-jubilee', name: 'Chikmagalur 80:20 Filter Roast', unit: 'kg', currentStock: 5.2, minThreshold: 3, costPerUnit: 620, supplier: 'Bababudangiri Roasters', expiryDate: '2027-04-15', updatedAt: new Date().toISOString() },
  { id: 'ing-ghee-hyd', branchId: 'hyd-jubilee', name: 'Cultured Cow Ghee', unit: 'kg', currentStock: 2.8, minThreshold: 3, costPerUnit: 740, supplier: 'Guntur Farms', expiryDate: '2027-05-10', updatedAt: new Date().toISOString() },
  { id: 'ing-batter-hyd', branchId: 'hyd-jubilee', name: 'Fermented Dosa & Idli Batter', unit: 'kg', currentStock: 28, minThreshold: 12, costPerUnit: 52, supplier: 'In-House Kitchen', expiryDate: '2026-12-20', updatedAt: new Date().toISOString() },
  { id: 'ing-rose-hyd', branchId: 'hyd-jubilee', name: 'Kannauj Rose Syrup', unit: 'L', currentStock: 4.5, minThreshold: 2, costPerUnit: 310, supplier: 'Aroma Heritage', expiryDate: '2027-10-01', updatedAt: new Date().toISOString() },
];
