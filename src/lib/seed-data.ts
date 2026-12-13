import type {
  BellSlot,
  CafeConfig,
  CalendarHoliday,
  DayOfWeekName,
  ExpectedRushWindow,
  MenuItem,
  Order,
  RushSlotKey,
  StaffProfileInternal,
} from "@/types";

// =============================================================================
// 15 Authentic Rathinam Technical Campus Café Items (EN + TA + Photos)
// =============================================================================
export const INITIAL_MENU_ITEMS: MenuItem[] = [
  {
    id: "menu-masala-tea",
    slug: "masala-tea",
    name_en: "Masala Tea",
    name_ta: "மசாலா டீ",
    description_en: "Ginger-cardamom tea.",
    description_ta: "இஞ்சி ஏலக்காய் டீ.",
    category: "beverages",
    price: 15,
    photo_url: "https://images.unsplash.com/photo-1571934811356-5cc061b6821f?auto=format&fit=crop&w=600&q=80",
    prep_time_min: 2,
    is_ready_made: true,
    daily_stock: 250,
    remaining_stock: 185,
    reserved_stock: 0,
    is_available: true,
    sort_order: 1,
  },
  {
    id: "menu-filter-coffee",
    slug: "filter-coffee",
    name_en: "Filter Coffee",
    name_ta: "பில்டர் காபி",
    description_en: "Filter coffee served in davara.",
    description_ta: "டவரா பில்டர் காபி.",
    category: "beverages",
    price: 20,
    photo_url: "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=600&q=80",
    prep_time_min: 2,
    is_ready_made: true,
    daily_stock: 180,
    remaining_stock: 132,
    reserved_stock: 0,
    is_available: true,
    sort_order: 2,
  },
  {
    id: "menu-cold-boost",
    slug: "cold-boost",
    name_en: "Cold Boost",
    name_ta: "கோல்ட் பூஸ்ட்",
    description_en: "Chilled Boost milk shake.",
    description_ta: "குளிர் பூஸ்ட் பால்.",
    category: "beverages",
    price: 35,
    photo_url: "https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80",
    prep_time_min: 3,
    is_ready_made: false,
    daily_stock: 90,
    remaining_stock: 64,
    reserved_stock: 0,
    is_available: true,
    sort_order: 3,
  },
  {
    id: "menu-lime-soda",
    slug: "fresh-lime-soda",
    name_en: "Fresh Lime Soda",
    name_ta: "எலுமிச்சை சோடா",
    description_en: "Sweet and salt lemon soda.",
    description_ta: "இனிப்பு உப்பு எலுமிச்சை சோடா.",
    category: "beverages",
    price: 25,
    photo_url: "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80",
    prep_time_min: 2,
    is_ready_made: false,
    daily_stock: 100,
    remaining_stock: 78,
    reserved_stock: 0,
    is_available: true,
    sort_order: 4,
  },
  {
    id: "menu-veg-puff",
    slug: "veg-puff",
    name_en: "Veg Puff",
    name_ta: "வெஜ் பஃப்",
    description_en: "Onion-potato masala puff.",
    description_ta: "வெங்காய உருளை மசாலா பஃப்.",
    category: "bakery",
    price: 20,
    photo_url: "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80",
    prep_time_min: 1,
    is_ready_made: true,
    daily_stock: 150,
    remaining_stock: 98,
    reserved_stock: 0,
    is_available: true,
    sort_order: 5,
  },
  {
    id: "menu-egg-puff",
    slug: "egg-puff",
    name_en: "Egg Puff",
    name_ta: "முட்டை பஃப்",
    description_en: "Masala puff with half boiled egg.",
    description_ta: "அரை முட்டை மசாலா பஃப்.",
    category: "bakery",
    price: 25,
    photo_url: "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=80",
    prep_time_min: 1,
    is_ready_made: true,
    daily_stock: 120,
    remaining_stock: 72,
    reserved_stock: 0,
    is_available: true,
    sort_order: 6,
  },
  {
    id: "menu-samosa",
    slug: "crispy-samosa",
    name_en: "Crispy Samosa (2 pcs)",
    name_ta: "மொறுமொறு சமோசா (2)",
    description_en: "Onion-pea samosas with mint chutney.",
    description_ta: "புதினா சட்னியுடன் 2 சமோசா.",
    category: "snacks",
    price: 20,
    photo_url: "https://images.unsplash.com/photo-1601050690117-94f5f6fa8bd7?auto=format&fit=crop&w=600&q=80",
    prep_time_min: 1,
    is_ready_made: true,
    daily_stock: 180,
    remaining_stock: 112,
    reserved_stock: 0,
    is_available: true,
    sort_order: 7,
  },
  {
    id: "menu-medu-vada",
    slug: "medu-vada",
    name_en: "Medu Vada (2 pcs)",
    name_ta: "மெது வடை (2)",
    description_en: "Urad dal vadas with chutney and sambar.",
    description_ta: "சட்னி சாம்பாருடன் 2 வடை.",
    category: "snacks",
    price: 25,
    photo_url: "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=600&q=80",
    prep_time_min: 2,
    is_ready_made: true,
    daily_stock: 100,
    remaining_stock: 54,
    reserved_stock: 0,
    is_available: true,
    sort_order: 8,
  },
  {
    id: "menu-idli-sambar",
    slug: "idli-sambar",
    name_en: "Idli & Sambar (3 pcs)",
    name_ta: "இட்லி & சாம்பார் (3)",
    description_en: "Steamed idlis with sambar and chutney.",
    description_ta: "சாம்பார் சட்னியுடன் 3 இட்லி.",
    category: "breakfast",
    price: 35,
    photo_url: "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=600&q=80",
    prep_time_min: 3,
    is_ready_made: true,
    daily_stock: 120,
    remaining_stock: 68,
    reserved_stock: 0,
    is_available: true,
    sort_order: 9,
  },
  {
    id: "menu-masala-dosa",
    slug: "masala-dosa",
    name_en: "Masala Dosa",
    name_ta: "மசாலா தோசை",
    description_en: "Roast dosa with potato masala.",
    description_ta: "உருளை மசாலா தோசை.",
    category: "breakfast",
    price: 55,
    photo_url: "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=600&q=80",
    prep_time_min: 6,
    is_ready_made: false,
    daily_stock: 80,
    remaining_stock: 46,
    reserved_stock: 0,
    is_available: true,
    sort_order: 10,
  },
  {
    id: "menu-veg-fried-rice",
    slug: "veg-fried-rice",
    name_en: "Veg Fried Rice",
    name_ta: "வெஜ் ஃப்ரைட் ரைஸ்",
    description_en: "Tossed vegetable fried rice.",
    description_ta: "காய்கறி ஃப்ரைட் ரைஸ்.",
    category: "meals",
    price: 75,
    photo_url: "https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=600&q=80",
    prep_time_min: 8,
    is_ready_made: false,
    daily_stock: 90,
    remaining_stock: 52,
    reserved_stock: 0,
    is_available: true,
    sort_order: 11,
  },
  {
    id: "menu-chicken-biryani",
    slug: "chicken-biryani",
    name_en: "Chicken Biryani (Mini)",
    name_ta: "சிக்கன் பிரியாணி (மினி)",
    description_en: "Seeraga samba chicken biryani with raita.",
    description_ta: "சீரக சம்பா சிக்கன் பிரியாணி & பச்சடி.",
    category: "meals",
    price: 110,
    photo_url: "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80",
    prep_time_min: 5,
    is_ready_made: false,
    daily_stock: 75,
    remaining_stock: 38,
    reserved_stock: 0,
    is_available: true,
    sort_order: 12,
  },
  {
    id: "menu-curd-rice",
    slug: "curd-rice",
    name_en: "Curd Rice & Pickle",
    name_ta: "தயிர் சாதம் & ஊறுகாய்",
    description_en: "Tempered curd rice with mango pickle.",
    description_ta: "தாளித்த தயிர் சாதம் & ஊறுகாய்.",
    category: "meals",
    price: 45,
    photo_url: "https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=600&q=80",
    prep_time_min: 3,
    is_ready_made: true,
    daily_stock: 80,
    remaining_stock: 44,
    reserved_stock: 0,
    is_available: true,
    sort_order: 13,
  },
  {
    id: "menu-veg-sandwich",
    slug: "veg-grilled-sandwich",
    name_en: "Veg Grilled Sandwich",
    name_ta: "வெஜ் கிரில்டு சான்ட்விச்",
    description_en: "Grilled veg and cheese sandwich.",
    description_ta: "காய்கறி சீஸ் கிரில்டு சான்ட்விச்.",
    category: "snacks",
    price: 50,
    photo_url: "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=600&q=80",
    prep_time_min: 5,
    is_ready_made: false,
    daily_stock: 70,
    remaining_stock: 42,
    reserved_stock: 0,
    is_available: true,
    sort_order: 14,
  },
  {
    id: "menu-maggi",
    slug: "maggi-masala",
    name_en: "Maggi Masala Noodles",
    name_ta: "மேகி மசாலா நூடுல்ஸ்",
    description_en: "Masala Maggi with onion and peas.",
    description_ta: "வெங்காயம் பட்டாணி மேகி.",
    category: "snacks",
    price: 45,
    photo_url: "https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?auto=format&fit=crop&w=600&q=80",
    prep_time_min: 6,
    is_ready_made: false,
    daily_stock: 90,
    remaining_stock: 0, // One item starts sold out to demonstrate Sold Out badge!
    reserved_stock: 0,
    is_available: false,
    sort_order: 15,
  },
];

// =============================================================================
// Default Accounts (1 per role for Demo & Seed)
// =============================================================================
export const INITIAL_PROFILES: StaffProfileInternal[] = [
  {
    id: "user-student-1",
    role: "customer",
    full_name: "Karthik Subramanian",
    roll_number: "RTC2026BCY077",
    email: "karthik.bcy077@gmail.com",
    is_active: true,
    monthly_budget: 1500,
    token_version: 1,
    last_active_at: new Date().toISOString(),
    created_at: new Date(Date.now() - 20 * 86400000).toISOString(),
  },
  {
    id: "user-student-2",
    role: "customer",
    full_name: "Priya Dharshini",
    roll_number: "RTC2026CSE042",
    email: "priya.cse042@rathinam.in",
    is_active: true,
    monthly_budget: 1200,
    token_version: 1,
    last_active_at: new Date().toISOString(),
    created_at: new Date(Date.now() - 20 * 86400000).toISOString(),
  },
  {
    id: "staff-counter-1",
    role: "counter",
    full_name: "Senthil Kumar (Counter)",
    roll_number: null,
    email: "counter@rtc-cafe.local",
    pin: "1111",
    is_active: true,
    monthly_budget: null,
    token_version: 1,
    last_active_at: new Date().toISOString(),
    created_at: new Date(Date.now() - 30 * 86400000).toISOString(),
  },
  {
    id: "staff-cook-1",
    role: "cook",
    full_name: "Murugan Chef (Kitchen)",
    roll_number: null,
    email: "cook@rtc-cafe.local",
    pin: "2222",
    is_active: true,
    monthly_budget: null,
    token_version: 1,
    last_active_at: new Date().toISOString(),
    created_at: new Date(Date.now() - 30 * 86400000).toISOString(),
  },
  {
    id: "staff-service-1",
    role: "service",
    full_name: "Deepa (Service Desk)",
    roll_number: null,
    email: "service@rtc-cafe.local",
    pin: "3333",
    is_active: true,
    monthly_budget: null,
    token_version: 1,
    last_active_at: new Date().toISOString(),
    created_at: new Date(Date.now() - 30 * 86400000).toISOString(),
  },
  {
    id: "staff-owner-1",
    role: "owner",
    full_name: "Rajeshwari (Café Owner)",
    roll_number: null,
    email: "owner@rtc-cafe.local",
    pin: "9999",
    is_active: true,
    monthly_budget: null,
    token_version: 1,
    last_active_at: new Date().toISOString(),
    created_at: new Date(Date.now() - 60 * 86400000).toISOString(),
  },
];

// =============================================================================
// CSV Data (exact mirror of ./data/*.csv for instant zero-I/O client/server use)
// =============================================================================
export const DEFAULT_BELL_TIMETABLE: BellSlot[] = [
  { start: "09:00", end: "09:45", type: "period", label: "Period 1" },
  { start: "09:45", end: "10:30", type: "period", label: "Period 2" },
  { start: "10:30", end: "10:45", type: "break", label: "Short break" },
  { start: "10:45", end: "11:30", type: "period", label: "Period 3" },
  { start: "11:30", end: "12:15", type: "lunch", label: "Lunch" },
  { start: "12:15", end: "13:15", type: "period", label: "Period 4" },
  { start: "13:15", end: "14:00", type: "period", label: "Period 5" },
  { start: "14:00", end: "14:45", type: "period", label: "Period 6" },
  { start: "14:45", end: "15:00", type: "break", label: "Short break" },
  { start: "15:00", end: "15:45", type: "period", label: "Period 7" },
  { start: "15:45", end: "16:30", type: "period", label: "Period 8" },
  { start: "16:30", end: "18:00", type: "after_college", label: "College over, cafe open till 6 PM" },
];

export const DEFAULT_EXPECTED_RUSH: ExpectedRushWindow[] = [
  { start: "08:30", end: "09:00", rush_level: "MEDIUM", reason: "Before first period (breakfast / tea)" },
  { start: "10:25", end: "10:50", rush_level: "HIGH", reason: "Short break 10:30-10:45 (+5 min before/after)" },
  { start: "11:25", end: "12:20", rush_level: "VERY_HIGH", reason: "Lunch 11:30-12:15" },
  { start: "14:40", end: "15:05", rush_level: "HIGH", reason: "Short break 14:45-15:00" },
  { start: "16:30", end: "17:15", rush_level: "MEDIUM", reason: "College over - evening snacks before leaving" },
  { start: "17:15", end: "18:00", rush_level: "LOW", reason: "Late evening until closing" },
];

export const DEFAULT_COLLEGE_CALENDAR: CalendarHoliday[] = [
  { date: "2026-11-05", day: "Thursday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2026-11-06", day: "Friday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2026-11-07", day: "Saturday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2026-11-08", day: "Sunday", type: "holiday", name: "Diwali", expected_crowd: "none" },
  { date: "2026-11-09", day: "Monday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2026-11-10", day: "Tuesday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2026-11-15", day: "Sunday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2026-11-21", day: "Saturday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2026-11-22", day: "Sunday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2026-11-29", day: "Sunday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2026-12-05", day: "Saturday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2026-12-06", day: "Sunday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2026-12-13", day: "Sunday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2026-12-19", day: "Saturday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2026-12-20", day: "Sunday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2026-12-24", day: "Thursday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2026-12-25", day: "Friday", type: "holiday", name: "Christmas", expected_crowd: "none" },
  { date: "2026-12-26", day: "Saturday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2026-12-27", day: "Sunday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2026-12-31", day: "Thursday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2027-01-14", day: "Thursday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2027-01-15", day: "Friday", type: "holiday", name: "Pongal", expected_crowd: "none" },
  { date: "2027-01-16", day: "Saturday", type: "holiday", name: "Mattu Pongal", expected_crowd: "none" },
  { date: "2027-01-17", day: "Sunday", type: "holiday", name: "Uzhavar Thirunal", expected_crowd: "none" },
  { date: "2027-01-18", day: "Monday", type: "holiday", name: "College holiday", expected_crowd: "none" },
  { date: "2027-01-19", day: "Tuesday", type: "holiday", name: "College holiday", expected_crowd: "none" },
];

export const DEFAULT_CAFE_CONFIG: CafeConfig = {
  open_time: "08:30",
  close_time: "18:00",
  working_days: "Mon-Sat",
  prep_buffer_min: 10,
  cafe_lat: Number(process.env.NEXT_PUBLIC_CAFE_LAT || 10.9317),
  cafe_lng: Number(process.env.NEXT_PUBLIC_CAFE_LNG || 76.9765),
  cafe_radius_m: Number(process.env.NEXT_PUBLIC_CAFE_RADIUS_METERS || 60),
  kitchen_capacity: 5,
  max_orders_per_slot: 45,
  demo_force_open: false,
};

// =============================================================================
// Deterministic 2-Week Simulated Order Generator (labeled "Simulated data" in UI)
// =============================================================================
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatTokenDisplay(dateStr: string, tokenNumber: number): string {
  const [, m, d] = dateStr.split("-").map(Number);
  const dd = String(d).padStart(2, "0");
  const mon = MONTHS[(m || 1) - 1] || "Dec";
  return `${dd}-${mon} #${tokenNumber}`;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const DAY_NAMES_SEED: DayOfWeekName[] = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

// Realistic day-of-week demand multipliers (Mon–Sat) so the weekly chart shows real patterns
const DAY_VOLUME_FACTOR: Record<DayOfWeekName, number> = {
  Sunday: 0,
  Monday: 1.05,
  Tuesday: 1.0,
  Wednesday: 1.15,
  Thursday: 0.95,
  Friday: 1.25,
  Saturday: 0.72,
};

export function generateTwoWeeksSimulatedOrders(baseDate = new Date()): Order[] {
  return generateFourWeeksSimulatedOrders(baseDate);
}

export function generateFourWeeksSimulatedOrders(baseDate = new Date()): Order[] {
  const rand = seededRand(20261213);
  const holidaySet = new Set(DEFAULT_COLLEGE_CALENDAR.map((h) => h.date));
  const orders: Order[] = [];

  const slotTemplates: Array<{
    rushSlot: RushSlotKey;
    hour: number;
    min: number;
    count: number;
    pool: string[];
  }> = [
    {
      rushSlot: "break_1030",
      hour: 10,
      min: 30,
      count: 14,
      pool: [
        "menu-masala-tea",
        "menu-masala-tea",
        "menu-veg-puff",
        "menu-samosa",
        "menu-filter-coffee",
        "menu-egg-puff",
        "menu-idli-sambar",
      ],
    },
    {
      rushSlot: "lunch_1130",
      hour: 11,
      min: 35,
      count: 18,
      pool: [
        "menu-chicken-biryani",
        "menu-veg-fried-rice",
        "menu-curd-rice",
        "menu-masala-dosa",
        "menu-lime-soda",
        "menu-idli-sambar",
      ],
    },
    {
      rushSlot: "break_1445",
      hour: 14,
      min: 45,
      count: 11,
      pool: [
        "menu-masala-tea",
        "menu-samosa",
        "menu-veg-puff",
        "menu-cold-boost",
        "menu-veg-sandwich",
        "menu-medu-vada",
      ],
    },
    {
      rushSlot: "after_college_1630",
      hour: 16,
      min: 35,
      count: 8,
      pool: [
        "menu-masala-tea",
        "menu-samosa",
        "menu-veg-sandwich",
        "menu-egg-puff",
        "menu-cold-boost",
        "menu-filter-coffee",
      ],
    },
  ];

  const menuById = new Map(INITIAL_MENU_ITEMS.map((m) => [m.id, m]));
  const sampleNames = [
    { id: "user-student-1", name: "Karthik Subramanian", roll: "RTC2026BCY077" },
    { id: "user-student-2", name: "Priya Dharshini", roll: "RTC2026CSE042" },
    { id: null, name: "Arun Prakash", roll: "RTC2026ECE019" },
    { id: null, name: "Divya Bharathi", roll: "RTC2026IT088" },
    { id: null, name: "Vigneshwaran", roll: "RTC2026MECH014" },
  ];

  // Generate past 28 days (4 full weeks) for accurate day-of-week x slot prep forecasting
  for (let dayOffset = 28; dayOffset >= 1; dayOffset--) {
    const d = new Date(baseDate.getTime() - dayOffset * 86400000);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const dateStr = `${yyyy}-${mm}-${dd}`;
    const dayOfWeek = DAY_NAMES_SEED[d.getDay()] || "Monday";
    if (d.getDay() === 0 || holidaySet.has(dateStr)) continue;

    const dayFactor = DAY_VOLUME_FACTOR[dayOfWeek] || 1;
    let tokenSeq = 0;

    for (const slot of slotTemplates) {
      // Saturdays have fewer after-college orders
      const slotFactor =
        dayOfWeek === "Saturday" && slot.rushSlot === "after_college_1630" ? 0.45 : 1;
      const nOrders = Math.max(
        3,
        Math.round(slot.count * dayFactor * slotFactor * (0.8 + rand() * 0.4))
      );
      for (let i = 0; i < nOrders; i++) {
        tokenSeq += 1;
        const minuteJitter = Math.floor(rand() * 20);
        const created = new Date(
          `${dateStr}T${String(slot.hour).padStart(2, "0")}:${String(
            Math.min(59, slot.min + minuteJitter)
          ).padStart(2, "0")}:00+05:30`
        );

        const isKarthik = rand() < 0.16;
        const customer = isKarthik
          ? sampleNames[0]
          : sampleNames[1 + Math.floor(rand() * (sampleNames.length - 1))];

        const chosenIds: string[] =
          isKarthik && slot.rushSlot === "break_1030"
            ? ["menu-masala-tea", "menu-veg-puff"]
            : [
                slot.pool[Math.floor(rand() * slot.pool.length)],
                ...(rand() < 0.45 ? [slot.pool[Math.floor(rand() * slot.pool.length)]] : []),
              ];

        const uniqueIds = Array.from(new Set(chosenIds));
        const orderId = `sim-${dateStr}-${tokenSeq}`;
        const items = uniqueIds.map((mid, idx) => {
          const m = menuById.get(mid) || INITIAL_MENU_ITEMS[0];
          const qty = rand() < 0.25 ? 2 : 1;
          return {
            id: `${orderId}-i${idx}`,
            order_id: orderId,
            menu_item_id: m.id,
            item_name_en: m.name_en,
            item_name_ta: m.name_ta,
            category: m.category,
            locked_unit_price: m.price,
            quantity: qty,
            prep_time_min: m.prep_time_min,
            is_ready_made: m.is_ready_made,
          };
        });

        const total = items.reduce((acc, it) => acc + it.locked_unit_price * it.quantity, 0);
        const estWait = Math.max(
          2,
          Math.round(items.reduce((a, b) => a + b.prep_time_min * b.quantity, 0) * 0.9)
        );
        const actualPrep = Math.max(1, Math.round(estWait * (0.8 + rand() * 0.5)));
        const isCash = rand() < 0.35;
        const isUncollected = rand() < (slot.rushSlot === "lunch_1130" ? 0.065 : 0.03);

        orders.push({
          id: orderId,
          idempotency_key: `idem-${orderId}`,
          customer_id: customer.id,
          customer_name: customer.name,
          customer_roll_number: customer.roll,
          session_id: null,
          token_date: dateStr,
          order_day_of_week: dayOfWeek,
          rush_slot: slot.rushSlot,
          token_number: tokenSeq,
          token_display: formatTokenDisplay(dateStr, tokenSeq),
          pickup_code: String(1000 + Math.floor(rand() * 9000)),
          pickup_code_used: !isUncollected,
          payment_method: isCash ? "cash" : "upi_razorpay",
          payment_status: "paid",
          razorpay_order_id: isCash ? null : `order_sim_${dateStr}_${tokenSeq}`,
          razorpay_payment_id: isCash ? null : `pay_sim_${dateStr}_${tokenSeq}`,
          order_status: isUncollected ? "uncollected" : "delivered",
          is_bulk_order: false,
          scheduled_slot: null,
          subtotal: total,
          total_amount: total,
          estimated_wait_min: estWait,
          actual_prep_min: actualPrep,
          staff_id: isCash ? "staff-counter-1" : null,
          paid_at: created.toISOString(),
          preparing_at: new Date(created.getTime() + 60000).toISOString(),
          ready_at: new Date(created.getTime() + actualPrep * 60000).toISOString(),
          delivered_at: isUncollected
            ? null
            : new Date(created.getTime() + (actualPrep + 3) * 60000).toISOString(),
          reminder_5m_sent: isUncollected,
          stock_reserved_until: null,
          is_simulated: true,
          created_at: created.toISOString(),
          items,
        });
      }
    }
  }

  // Also add 4 live-looking active orders for TODAY so kitchen/board/service screens look alive immediately
  const todayStr = `${baseDate.getFullYear()}-${String(baseDate.getMonth() + 1).padStart(2, "0")}-${String(baseDate.getDate()).padStart(2, "0")}`;
  const liveSpecs = [
    {
      token: 25,
      name: "Priya Dharshini",
      roll: "RTC2026CSE042",
      custId: "user-student-2",
      status: "ready" as const,
      minsAgo: 9,
      est: 5,
      code: "4821",
      method: "upi_razorpay" as const,
      itemIds: ["menu-masala-tea", "menu-samosa"],
    },
    {
      token: 26,
      name: "Arun Prakash",
      roll: "RTC2026ECE019",
      custId: null,
      status: "preparing" as const,
      minsAgo: 11, // > 1.5x of 6 min estimate -> highlights RED in kitchen!
      est: 6,
      code: "7392",
      method: "cash" as const,
      itemIds: ["menu-masala-dosa", "menu-filter-coffee"],
    },
    {
      token: 27,
      name: "Divya Bharathi",
      roll: "RTC2026IT088",
      custId: null,
      status: "paid" as const,
      minsAgo: 3,
      est: 8,
      code: "5164",
      method: "upi_razorpay" as const,
      itemIds: ["menu-veg-fried-rice", "menu-lime-soda"],
    },
    {
      token: 28,
      name: "Vigneshwaran",
      roll: "RTC2026MECH014",
      custId: null,
      status: "paid" as const,
      minsAgo: 2,
      est: 2,
      code: "8903",
      method: "cash" as const,
      itemIds: ["menu-masala-tea", "menu-veg-puff"],
    },
  ];

  for (const spec of liveSpecs) {
    const created = new Date(baseDate.getTime() - spec.minsAgo * 60000);
    const oid = `live-${todayStr}-${spec.token}`;
    const items = spec.itemIds.map((mid, idx) => {
      const m = menuById.get(mid)!;
      return {
        id: `${oid}-i${idx}`,
        order_id: oid,
        menu_item_id: m.id,
        item_name_en: m.name_en,
        item_name_ta: m.name_ta,
        category: m.category,
        locked_unit_price: m.price,
        quantity: 1,
        prep_time_min: m.prep_time_min,
        is_ready_made: m.is_ready_made,
      };
    });
    const total = items.reduce((a, b) => a + b.locked_unit_price * b.quantity, 0);
    orders.push({
      id: oid,
      idempotency_key: `idem-${oid}`,
      customer_id: spec.custId,
      customer_name: spec.name,
      customer_roll_number: spec.roll,
      session_id: null,
      token_date: todayStr,
      token_number: spec.token,
      token_display: formatTokenDisplay(todayStr, spec.token),
      pickup_code: spec.code,
      pickup_code_used: false,
      payment_method: spec.method,
      payment_status: "paid",
      razorpay_order_id: spec.method === "upi_razorpay" ? `order_live_${spec.token}` : null,
      razorpay_payment_id: spec.method === "upi_razorpay" ? `pay_live_${spec.token}` : null,
      order_status: spec.status,
      is_bulk_order: false,
      scheduled_slot: null,
      subtotal: total,
      total_amount: total,
      estimated_wait_min: spec.est,
      actual_prep_min: spec.status === "ready" ? 4 : null,
      staff_id: spec.method === "cash" ? "staff-counter-1" : null,
      paid_at: created.toISOString(),
      preparing_at: spec.status === "preparing" || spec.status === "ready" ? new Date(created.getTime() + 60000).toISOString() : null,
      ready_at: spec.status === "ready" ? new Date(baseDate.getTime() - 2 * 60000).toISOString() : null,
      delivered_at: null,
      reminder_5m_sent: false,
      stock_reserved_until: null,
      is_simulated: true,
      created_at: created.toISOString(),
      items,
    });
  }

  return orders;
}
