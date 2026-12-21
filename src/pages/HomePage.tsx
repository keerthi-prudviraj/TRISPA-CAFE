import { Link } from 'react-router-dom';
import { ArrowRight, QrCode, MapPin } from 'lucide-react';
import { useCafe } from '../context/CafeContext.tsx';
import { HERO_IMAGE, IMG_CHAI, IMG_CHAAT, IMG_COFFEE, IMG_DESSERTS, IMG_TIFFINS } from '../data/catalog.ts';
import { SafeImage } from '../components/SystemUi.tsx';

export function HomePage() {
  const { products, categories, branches, selectedBranch, setSelectedBranchId, addToCart, language, t } = useCafe();

  const featured = products.filter((p) => p.featured).slice(0, 6);
  const categoryShowcase = [
    { id: 'tea-coffee', title: 'Tea & Coffee', image: IMG_CHAI, sub: 'Irani chai · Masala · Filter roast' },
    { id: 'tiffins', title: 'South Tiffins', image: IMG_TIFFINS, sub: 'Ghee dosa · Idli · Medu vada' },
    { id: 'chaat', title: 'Royal Chaat', image: IMG_CHAAT, sub: 'Dahi puri · Sev puri · Pav bhaji' },
    { id: 'cold-beverages', title: 'Cold Brews & Shakes', image: IMG_COFFEE, sub: 'Cold coffee · Juices · Mocktails' },
    { id: 'desserts', title: 'Desserts & Falooda', image: IMG_DESSERTS, sub: 'Rose falooda · Kulfi · Jamun' },
  ];

  const getLocalizedName = (item: { name: string; nameTe?: string; nameHi?: string }) => {
    if (language === 'te' && item.nameTe) return item.nameTe;
    if (language === 'hi' && item.nameHi) return item.nameHi;
    return item.name;
  };

  return (
    <div>
      {/* 1. Editorial Hero */}
      <section className="relative min-h-[78vh] flex items-end bg-[#0F2820] overflow-hidden">
        <SafeImage
          src={HERO_IMAGE}
          alt="TRISPA CAFÉ heritage interior at golden hour"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F2820]/92 via-[#0F2820]/45 to-[#0F2820]/20" />
        <div className="relative z-10 max-w-[1200px] mx-auto w-full px-5 pb-16 pt-28">
          <p className="text-xs font-medium tracking-[0.18em] text-[#DFBC80] mb-4">
            {t('tagline')}
          </p>
          <h1
            className="font-display text-white font-semibold max-w-3xl leading-[1.06] mb-5"
            style={{ fontSize: 'clamp(2.5rem, 5vw, 4.25rem)', textWrap: 'balance' }}
          >
            {t('heroTitle')}
          </h1>
          <p className="text-base text-[#F7F0E3]/85 max-w-xl leading-relaxed mb-8">
            {t('heroSubtitle')}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/menu"
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#C69A55] text-[#0F2820] text-sm font-semibold hover:bg-[#DFBC80] transition-colors whitespace-nowrap"
            >
              {t('exploreMenu')}
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/menu?checkin=1"
              className="inline-flex items-center gap-2 px-5 py-3 border border-[#F7F0E3]/45 text-white text-sm font-medium hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <QrCode className="w-4 h-4" />
              {t('scanOrder')}
            </Link>
          </div>
        </div>
      </section>

      {/* 2. Branch Context Strip */}
      <section className="bg-white border-b border-[#30221B]/10">
        <div className="max-w-[1200px] mx-auto px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-[#30221B]">
            <MapPin className="w-4 h-4 text-[#C69A55] shrink-0" />
            <span className="font-medium">Ordering from</span>
            <select
              value={selectedBranch.id}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              aria-label="Select café branch"
              className="bg-transparent font-semibold text-[#16382D] border-b border-[#16382D]/30 pb-0.5 focus:outline-none cursor-pointer"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} — {b.city}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-[#6A584E] tabular-nums">
            {selectedBranch.hours} · {selectedBranch.phone} · {categories.length} menu crafts
          </p>
        </div>
      </section>

      {/* 3. Explore by Craft */}
      <section className="max-w-[1200px] mx-auto px-5 pt-16 pb-12">
        <div className="flex items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-medium text-[#C69A55] mb-1">Kitchen Stations</p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#16382D]">
              {t('categoriesTitle')}
            </h2>
          </div>
          <Link to="/menu" className="text-sm font-medium text-[#16382D] hover:text-[#C69A55] transition-colors whitespace-nowrap">
            View all {products.length} items →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
          {categoryShowcase.map((cat) => (
            <Link
              key={cat.id}
              to={`/menu?category=${cat.id}`}
              className="group block bg-white border border-[#30221B]/10 hover:border-[#C69A55] transition-colors overflow-hidden"
            >
              <div className="aspect-[4/3] overflow-hidden bg-[#EFE5D3]">
                <SafeImage
                  src={cat.image}
                  alt={cat.title}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </div>
              <div className="p-4">
                <h3 className="font-display text-xl font-semibold text-[#16382D]">{cat.title}</h3>
                <p className="text-xs text-[#6A584E] mt-1">{cat.sub}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 4. Signature Pourings & Classics */}
      <section className="max-w-[1200px] mx-auto px-5 py-12">
        <div className="flex items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-medium text-[#C69A55] mb-1">House Favourites</p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#16382D]">
              {t('featuredTitle')}
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
          {featured.map((item) => (
            <article key={item.id} className="bg-white border border-[#30221B]/10 flex flex-col">
              <div className="aspect-[4/3] overflow-hidden bg-[#EFE5D3]">
                <SafeImage
                  src={item.image}
                  alt={item.name}
                  className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <p className="text-xs text-[#6A584E] mb-1.5">
                  {item.station} · {item.prepTimeMins} mins · {item.isVeg ? 'Vegetarian' : 'Non-Veg'}
                </p>
                <h3 className="font-display text-2xl font-semibold text-[#16382D] leading-tight">
                  {getLocalizedName(item)}
                </h3>
                <p className="text-sm text-[#6A584E] mt-2 leading-relaxed line-clamp-2 flex-1">
                  {item.description}
                </p>
                <div className="flex items-center justify-between mt-5 pt-4 border-t border-[#30221B]/8">
                  <span className="font-mono text-base font-semibold text-[#16382D] tabular-nums">
                    ₹{item.price}
                  </span>
                  <button
                    type="button"
                    disabled={!item.available}
                    onClick={() => addToCart(item)}
                    className="px-4 py-2 bg-[#16382D] text-white text-xs font-medium hover:bg-[#0F2820] disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    {item.available ? t('add') : 'Unavailable'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 5. Quiet Brand Story Band */}
      <section className="max-w-[1200px] mx-auto px-5 py-14">
        <div className="bg-[#16382D] text-[#F7F0E3] grid grid-cols-1 lg:grid-cols-2 items-stretch">
          <div className="p-10 lg:p-14 flex flex-col justify-center">
            <p className="text-xs font-medium tracking-[0.16em] text-[#DFBC80] mb-3">Our Craft & Hospitality</p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold leading-tight mb-4" style={{ textWrap: 'balance' }}>
              Rooted in slow-simmered Deccani tradition, served with modern precision.
            </h2>
            <p className="text-sm text-[#F7F0E3]/80 leading-relaxed mb-7 max-w-lg">
              Every table across our Hyderabad and Mumbai lounges connects straight to seven specialized kitchen stations. Order seamlessly from your phone without waiting, earn loyalty points on every brew, and follow each dish live to your table.
            </p>
            <div className="flex flex-wrap gap-6 text-xs text-[#DFBC80] border-t border-[#F7F0E3]/15 pt-5">
              <span>07 Live Kitchen Stations</span>
              <span>·</span>
              <span>03 Heritage Branches</span>
              <span>·</span>
              <span>English · తెలుగు · हिन्दी</span>
            </div>
          </div>
          <div className="min-h-[280px] overflow-hidden bg-[#0F2820]">
            <SafeImage
              src={IMG_COFFEE}
              alt="Freshly poured South Indian filter coffee in brass davara"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
