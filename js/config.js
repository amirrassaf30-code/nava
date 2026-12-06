/* ==========================================================
   NAVA — تنظیمات قابل ویرایش
   برای تغییر ظاهر، نام، نقشه‌ها، سرویس‌ها و آیکون‌ها فقط این فایل را ویرایش کن.
   نکته: API Key سمت مرورگر قابل مشاهده است؛ کلیدها را فقط با محدودیت دامنه و سهمیه استفاده کن.
   ========================================================== */
window.NAVA_CONFIG = {
  app: {
    name: "NAVA",                 // نام برنامه
    tagline: "SMART NAVIGATION",  // زیرعنوان لوگو
    logoText: "N",                // نوشته داخل لوگو
    pageTitle: "NAVA | مسیریاب هوشمند",
    description: "NAVA — مسیریاب هوشمند و مدرن"
  },

  // رنگ‌های اصلی رابط کاربری؛ مقدارها را با کد HEX عوض کن.
  colors: {
    primary: "#0aa88f",           // رنگ اصلی و سبز فیروزه‌ای
    secondary: "#477be8",         // رنگ دوم / آبی
    accent: "#ef6c79",            // رنگ تأکیدی / صورتی-قرمز
    route: "#0aa88f",             // مسیر انتخاب‌شده
    alternateRoute: "#9aa9ad",    // مسیرهای جایگزین
    origin: "#0aa88f",            // نشانگر مبدأ
    destination: "#ef6c79",       // نشانگر مقصد
    background: "#edf3f1",
    panel: "rgba(255,255,255,.96)",
    text: "#172b32",
    muted: "#75858b"
  },

  // مرکز اولیه نقشه (برای مثال تهران). این تنظیم، GPS را تغییر نمی‌دهد.
  map: {
    initialCenter: [35.7, 51.4],
    initialZoom: 12,
    minZoom: 3,
    maxZoom: 20,
    defaultLayer: "normal",
    tiles: {
      // {s}, {z}, {x}, {y}, {r} را در URLهای سازگار با Leaflet حفظ کن.
      normal: {
        url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        options: { maxZoom: 19, attribution: "© OpenStreetMap contributors" }
      },
      dark: {
        url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
        options: { maxZoom: 20, attribution: "© OpenStreetMap © CARTO" }
      },
      satellite: {
        url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        options: { maxZoom: 19, attribution: "Tiles © Esri" }
      },
      // توپوگرافی (ارتفاع و خطوط تراز) — برای کوه‌نوردی و جاده‌های کوهستانی
      topo: {
        url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
        options: { maxZoom: 17, attribution: "Map data © OpenStreetMap, SRTM · OpenTopoMap (CC-BY-SA)" }
      },
      // لایهٔ برچسب شفاف روی ماهواره (نام شهر، خیابان، مرز). در حالت «ماهواره + نام» استفاده می‌شود.
      labels: {
        url: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        options: { maxZoom: 19, attribution: "" }
      }
      // نمونه سرویس دارای API: url: "https://.../{z}/{x}/{y}?key=YOUR_API_KEY"
    }
  },

  // آدرس سرویس‌های جست‌وجو، مسیریابی و مکان‌های اطراف
  services: {
    geocodingSearch: "https://nominatim.openstreetmap.org/search",
    reverseGeocoding: "https://nominatim.openstreetmap.org/reverse",
    carRouting: "https://router.project-osrm.org/route/v1/driving",
    walkingCyclingRouting: "https://valhalla1.openstreetmap.de/route",
    nearbyPlaces: "https://overpass-api.de/api/interpreter",
    nearbyRadiusMeters: 2500,
    googleMapsShare: "https://www.google.com/maps?q="
  },

  // تنظیمات راهنمای زنده (ناوبری)
  navigation: {
    followZoom: 17,              // زوم هنگام دنبال کردن موقعیت
    announceWithinMeters: 250,   // از این فاصله به بعد پیچ بعدی با صدا اعلام می‌شود
    offRouteMeters: 60,          // بیشترین فاصلهٔ مجاز از مسیر (با دقت GPS تنظیم می‌شود)
    reroute: true,               // خروج از مسیر → محاسبهٔ خودکار مسیر جدید
    rerouteCooldownMs: 20000,    // فاصلهٔ حداقلی بین دو محاسبهٔ مجدد
    staleFixMs: 12000            // اگر این مدت موقعیت معتبر نیامد، هشدار سیگنال نشان داده می‌شود
  },

  // تنظیمات مسیر و ظاهر نشانگرها
  routing: {
    alternatives: 3,
    selectedRouteWidth: 8,
    alternateRouteWidth: 4,
    selectedRouteOpacity: 1,
    alternateRouteOpacity: 0.58
  },
  markers: { origin: "#0aa88f", destination: "#ef6c79" },

  // آیکون‌ها و نوشته‌های کوتاه قابل تغییر؛ SVGهای اصلی از index.html می‌آیند.
  icons: {
    logo: "N",
    locate: "◎",
    zoomIn: "+",
    zoomOut: "−",
    follow: "➤",
    fullscreen: "⛶",
    clear: "✕",
    copyCoordinates: "⌖"
  },

  // آستانه‌های GPS عین نسخه فعلی حفظ شده‌اند؛ تغییرشان توصیه نمی‌شود.
  gps: {
    initialMaxAccuracyMeters: 100,
    watchMaxAccuracyMeters: 60,
    enableHighAccuracy: true,
    maximumAge: 0,
    initialTimeoutMs: 25000,
    watchTimeoutMs: 20000
  }
};
