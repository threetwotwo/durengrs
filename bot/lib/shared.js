// GENERATED from src/shared by scripts/build-bot-shared.mjs. Do not edit: change src/shared, then npm run build:bot-shared.
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/shared/index.ts
var index_exports = {};
__export(index_exports, {
  ACTIONS: () => ACTIONS,
  ACTION_INFO: () => ACTION_INFO,
  CASE_EVENTS: () => CASE_EVENTS,
  CASE_EVENT_INFO: () => CASE_EVENT_INFO,
  CASE_STATUSES: () => CASE_STATUSES,
  CASE_STATUS_INFO: () => CASE_STATUS_INFO,
  CASE_UPDATES: () => CASE_UPDATES,
  DEFAULT_LABEL_RULES: () => DEFAULT_LABEL_RULES,
  DELIVERY_ITEMS: () => DELIVERY_ITEMS,
  ENGINE_STAGE_WORDS: () => ENGINE_STAGE_WORDS,
  FAIL_REASONS: () => FAIL_REASONS,
  FARM_NAME: () => FARM_NAME,
  FARM_STAGES: () => FARM_STAGES,
  FARM_STAGE_INFO: () => FARM_STAGE_INFO,
  FIXED_PCT: () => FIXED_PCT,
  FLIP_PCT: () => FLIP_PCT,
  FRUIT_STAGES: () => FRUIT_STAGES,
  HEALTH: () => HEALTH,
  HEALTH_INFO: () => HEALTH_INFO,
  HISTORY_DAYS: () => HISTORY_DAYS,
  IMPROVING: () => IMPROVING,
  ISSUES: () => ISSUES,
  ISSUE_INFO: () => ISSUE_INFO,
  ITEM_ALIASES: () => ITEM_ALIASES,
  MAX_BAD: () => MAX_BAD,
  MIN_OUTCOMES: () => MIN_OUTCOMES,
  MOVE_PCT: () => MOVE_PCT,
  PHOTO_CACHE_CONTROL: () => PHOTO_CACHE_CONTROL,
  PHOTO_SIZES: () => PHOTO_SIZES,
  REASON_RIPENESS: () => REASON_RIPENESS,
  RECHECK_DAYS: () => RECHECK_DAYS,
  SEASON_GAP_DAYS: () => SEASON_GAP_DAYS,
  SEASON_TASK_OF: () => SEASON_TASK_OF,
  STOCK_UNITS: () => STOCK_UNITS,
  STORE_CATS: () => STORE_CATS,
  STORE_FLOWS: () => STORE_FLOWS,
  STORE_ITEMS: () => STORE_ITEMS,
  STORE_KINDS: () => STORE_KINDS,
  STORE_LOCS: () => STORE_LOCS,
  STORE_TARGET: () => STORE_TARGET,
  TREATMENT_PRODUCTS: () => TREATMENT_PRODUCTS,
  TREATMENT_WORDS: () => TREATMENT_WORDS,
  TREATS: () => TREATS,
  TRIAGE_RULES_VERSION: () => TRIAGE_RULES_VERSION,
  WEEK: () => WEEK,
  byTime: () => byTime,
  checkLabelRules: () => checkLabelRules,
  compareTreeIds: () => compareTreeIds,
  dayTotal: () => dayTotal,
  deliveryTotals: () => deliveryTotals,
  doseSuggestion: () => doseSuggestion,
  farmItem: () => farmItem,
  fruitOutcomes: () => fruitOutcomes,
  fruitRemaining: () => fruitRemaining,
  healthOf: () => healthOf,
  isAction: () => isAction,
  isFarmStage: () => isFarmStage,
  isIssue: () => isIssue,
  itemOf: () => itemOf,
  labelBatang: () => labelBatang,
  labelEst: () => labelEst,
  labelFruitset: () => labelFruitset,
  labelTajuk: () => labelTajuk,
  lastFruitCount: () => lastFruitCount,
  lineFromWeights: () => lineFromWeights,
  mergeLabelRules: () => mergeLabelRules,
  newItemId: () => newItemId,
  normalize: () => normalize,
  normalizeUnit: () => normalizeUnit,
  outsideWindow: () => outsideWindow,
  packFromName: () => packFromName,
  parseDeliveryText: () => parseDeliveryText,
  parseSku: () => parseSku,
  parseStoreText: () => parseStoreText,
  priceFlags: () => priceFlags,
  regularPerKg: () => regularPerKg,
  seasonDay: () => seasonDay,
  seasonStart: () => seasonStart,
  shelfDays: () => shelfDays,
  stageMismatch: () => stageMismatch,
  stockBalances: () => stockBalances,
  stockLevel: () => stockLevel,
  stockQty: () => stockQty,
  storeBalances: () => storeBalances,
  storeBoard: () => storeBoard,
  storeKey: () => storeKey,
  supplierName: () => supplierName,
  supplierSummary: () => supplierSummary,
  toItemUnit: () => toItemUnit,
  treatmentsInText: () => treatmentsInText,
  treeKpi: () => treeKpi,
  triageText: () => triageText,
  vendorKey: () => vendorKey,
  windowStats: () => windowStats,
  wordHits: () => wordHits,
  workerReply: () => workerReply,
  worstHealth: () => worstHealth
});
module.exports = __toCommonJS(index_exports);

// src/shared/text.ts
function normalize(text) {
  return (text || "").toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}.,\s]/gu, " ").replace(/\s+/g, " ").trim();
}
var SUFFIX = "(?:nya|lah|kah|pun)?";
function wordHits(text, kw) {
  const strict = kw.startsWith("=") || kw.replace(/\s/g, "").length <= 3;
  const k = kw.replace(/^=/, "");
  const esc = k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${esc}${strict ? "" : SUFFIX})(?=$|[^\\p{L}\\p{N}])`, "gu");
  const out = [];
  let m;
  while (m = re.exec(text)) {
    out.push(m.index + m[1].length);
    re.lastIndex = m.index + m[1].length + 1;
  }
  return out;
}

// src/shared/stages.ts
var FARM_STAGES = ["veg", "rest", "bud", "bloom", "set", "pingpong", "egg", "grow", "mature", "harvest", "post"];
var FARM_STAGE_INFO = {
  veg: {
    code: "veg",
    label: { id: "Vegetatif (tunas daun)", en: "Vegetative (leaf flush)" },
    sees: { id: "Daun muda baru keluar, warna terang", en: "New light-coloured young leaves" },
    engine: "recovery",
    keywords: ["tunas daun", "daun muda", "pupus", "flush", "vegetatif", "trubus"]
  },
  rest: {
    code: "rest",
    label: { id: "Daun tua, siap bunga", en: "Mature leaves, ready to flower" },
    sees: { id: "Daun tua hijau gelap, belum ada kuncup", en: "Dark mature leaves, no buds yet" },
    engine: "preflower",
    keywords: ["daun tua", "siap bunga", "belum berbunga", "belum ada bunga", "tidak berbunga", "tidak ada bunga", "no flower", "istirahat"]
  },
  bud: {
    code: "bud",
    label: { id: "Mata ketam", en: "Crab eye (flower buds)" },
    sees: { id: "Kuncup bulat kecil di dahan", en: "Small round buds on the branches" },
    engine: "preflower",
    keywords: ["mata ketam", "matketam", "kuncup", "bakal bunga", "calon bunga"]
  },
  bloom: {
    code: "bloom",
    label: { id: "Bunga mekar", en: "Flowers open" },
    sees: { id: "Bunga terbuka, mekar sore hari", en: "Open flowers, opening in the evening" },
    engine: "bloom",
    keywords: ["mekar", "berbunga", "bunga", "kembang"]
  },
  set: {
    code: "set",
    label: { id: "Pentil (buah jadi)", en: "Fruit set" },
    sees: { id: "Buah kecil setelah kelopak rontok", en: "Tiny fruit after the petals drop" },
    engine: "set",
    keywords: ["pentil", "buah jadi", "bakal buah", "buah kecil", "putik"]
  },
  pingpong: {
    code: "pingpong",
    label: { id: "Ping pong", en: "Ping-pong size" },
    sees: { id: "Buah sebesar bola pingpong", en: "Fruit the size of a ping-pong ball" },
    engine: "thin",
    keywords: ["ping pong", "pingpong", "pimpong", "=pp"]
  },
  egg: {
    code: "egg",
    label: { id: "Telor", en: "Egg size" },
    sees: { id: "Buah sebesar telur", en: "Fruit the size of an egg" },
    engine: "thin",
    keywords: ["telor", "telur"]
  },
  grow: {
    code: "grow",
    label: { id: "Buah besar", en: "Fruit growing" },
    sees: { id: "Buah membesar cepat", en: "Fruit growing fast" },
    engine: "grow",
    keywords: ["buah besar", "membesar", "sebesar kepala", "buah tua"]
  },
  mature: {
    code: "mature",
    label: { id: "Menjelang matang", en: "Maturing" },
    sees: { id: "Bulan terakhir: duri merenggang, bunyi ketukan nyaring", en: "Last month: spines spread, hollow sound when tapped" },
    engine: "mature",
    keywords: ["menjelang matang", "hampir matang", "mau matang", "duri merenggang"]
  },
  harvest: {
    code: "harvest",
    label: { id: "Panen", en: "Harvest" },
    sees: { id: "Buah jatuh atau dipetik", en: "Fruit falling or being picked" },
    engine: "harvest",
    keywords: ["panen", "dipanen", "petik", "dipetik", "buah jatuh", "jatuhan", "matang"]
  },
  post: {
    code: "post",
    label: { id: "Pemulihan", en: "Recovery" },
    sees: { id: "Setelah panen: pangkas, pupuk, tunggu tunas", en: "After harvest: prune, feed, wait for the flush" },
    engine: "recovery",
    keywords: ["habis panen", "selesai panen", "sudah panen", "sudah dipanen", "pemulihan", "pasca panen"]
  }
};
var ENGINE_STAGE_WORDS = {
  preflower: { id: "Belum berbunga", en: "Not flowering yet" },
  bloom: { id: "Bunga mekar", en: "In bloom" },
  set: { id: "Pentil", en: "Fruitlet (pentil)" },
  thin: { id: "Ping pong", en: "Ping pong" },
  grow: { id: "Telor / buah membesar", en: "Egg / fruit growing" },
  mature: { id: "Menjelang matang", en: "Maturing" },
  harvest: { id: "Panen", en: "Harvest" },
  recovery: { id: "Pemulihan", en: "Recovery" }
};
var isFarmStage = (s) => typeof s === "string" && FARM_STAGES.includes(s);
var COMPATIBLE = {
  veg: ["recovery", "preflower"],
  rest: ["preflower", "recovery"],
  bud: ["preflower"],
  bloom: ["bloom", "preflower"],
  set: ["set", "bloom", "thin"],
  pingpong: ["thin", "set", "grow"],
  egg: ["thin", "grow"],
  grow: ["grow", "thin", "mature"],
  mature: ["mature", "grow", "harvest"],
  harvest: ["harvest", "mature"],
  post: ["recovery", "harvest", "preflower"]
};
function stageMismatch(observed, expected) {
  return !!expected && !COMPATIBLE[observed].includes(expected);
}

// src/shared/issues.ts
var ISSUES = [
  "phytophthora_canker",
  "stem_fungus",
  "leaf_blight",
  "whitefly",
  "borer",
  "leaf_drop",
  "fruit_drop",
  "nutrient",
  "water",
  "other"
];
var ISSUE_INFO = {
  phytophthora_canker: {
    code: "phytophthora_canker",
    label: { id: "Kanker batang (getah merah)", en: "Stem canker (Phytophthora)" },
    topic: "phytophthora",
    health: "merah",
    nextStep: { id: "Foto dekat bagian batang yang basah/bergetah. Jangan dilukai dulu; admin akan cek hari ini.", en: "Take a close photo of the wet/oozing bark. Don't cut yet; the admin will check today." },
    keywords: ["kanker", "getah merah", "getah", "bergetah", "blendok", "busuk batang", "kulit basah", "batang basah", "kulit busuk", "phytophthora", "fitoftora"]
  },
  stem_fungus: {
    code: "stem_fungus",
    label: { id: "Jamur batang / dahan", en: "Stem or branch fungus" },
    topic: "diseases",
    health: "kuning",
    nextStep: { id: "Foto dekat jamurnya. Tandai dahan yang kena.", en: "Take a close photo of the fungus. Mark the affected branch." },
    keywords: ["jamur upas", "jamur batang", "jamur dahan", "jamur", "berjamur", "jamuran", "cendawan", "lumut kerak"]
  },
  leaf_blight: {
    code: "leaf_blight",
    label: { id: "Hawar daun", en: "Leaf blight" },
    topic: "diseases",
    health: "kuning",
    nextStep: { id: "Foto daun yang kena dari dekat dan satu foto seluruh tajuk.", en: "Take a close photo of the leaves and one of the whole canopy." },
    keywords: ["hawar", "daun gosong", "daun terbakar", "bercak daun", "daun bercak", "ujung daun kering", "daun kering"]
  },
  whitefly: {
    code: "whitefly",
    label: { id: "Kutu kebul", en: "Whitefly" },
    topic: "pests",
    health: "kuning",
    nextStep: { id: "Foto bagian bawah daun. Lihat apakah ada di pohon sebelah juga.", en: "Photograph the underside of the leaves. Check the neighbouring trees too." },
    keywords: ["kutu kebul", "kebul", "kutu putih", "kutu daun", "kutu"]
  },
  borer: {
    code: "borer",
    label: { id: "Penggerek", en: "Borer" },
    topic: "pests",
    health: "kuning",
    nextStep: { id: "Foto lubangnya dari dekat. Pisahkan buah yang berlubang.", en: "Close photo of the holes. Separate the bored fruit." },
    keywords: ["penggerek", "ulat", "lubang", "larva", "berlubang"]
  },
  leaf_drop: {
    code: "leaf_drop",
    label: { id: "Rontok daun", en: "Leaf drop" },
    topic: "water",
    health: "kuning",
    nextStep: { id: "Foto seluruh pohon dan tanah di bawahnya (kering atau tergenang?).", en: "Photograph the whole tree and the soil under it (dry or waterlogged?)." },
    keywords: ["rontok daun", "daun rontok", "daun gugur", "meranggas", "daun jatuh", "daun berguguran", "daun berjatuhan"]
  },
  fruit_drop: {
    code: "fruit_drop",
    label: { id: "Rontok bunga / buah", en: "Flower or fruit drop" },
    topic: "fruit",
    health: "kuning",
    nextStep: { id: "Hitung kira-kira berapa buah yang jatuh dan foto buahnya.", en: "Roughly count the fallen fruit and photograph them." },
    keywords: ["buah rontok", "rontok buah", "bunga rontok", "rontok bunga", "buah gugur", "buah berjatuhan", "berguguran", "berjatuhan", "rontok"]
  },
  nutrient: {
    code: "nutrient",
    label: { id: "Kurang hara (daun kuning / sedikit)", en: "Nutrient problem (yellow or few leaves)" },
    topic: "nutrition",
    health: "kuning",
    nextStep: { id: "Foto daun tua dan daun muda berdampingan.", en: "Photograph old and young leaves side by side." },
    keywords: ["daun kuning", "menguning", "kurang daun", "daun kurang", "daun pucat", "pucat"]
  },
  water: {
    code: "water",
    label: { id: "Air (kering / tergenang)", en: "Water (dry / waterlogged)" },
    topic: "water",
    health: "kuning",
    nextStep: { id: "Foto tanah di bawah tajuk.", en: "Photograph the soil under the canopy." },
    keywords: ["tergenang", "genangan", "banjir", "kebanjiran", "becek", "kekeringan", "layu", "melayu", "tanah kering"]
  },
  other: {
    code: "other",
    label: { id: "Lainnya", en: "Other" },
    topic: "diseases",
    health: "kuning",
    nextStep: { id: "Admin akan cek fotonya.", en: "The admin will check the photo." },
    keywords: []
  }
};
var isIssue = (s) => typeof s === "string" && ISSUES.includes(s);

// src/shared/health.ts
var HEALTH = ["hijau", "kuning", "merah"];
var HEALTH_INFO = {
  hijau: { label: { id: "Hijau", en: "Green" }, condition: "healthy", meaning: { id: "Sehat", en: "Healthy" } },
  kuning: { label: { id: "Kuning", en: "Yellow" }, condition: "minor", meaning: { id: "Ada masalah, pantau", en: "Has a problem, watch it" } },
  merah: { label: { id: "Merah", en: "Red" }, condition: "emergency", meaning: { id: "Darurat, tangani segera", en: "Emergency, act now" } }
};
var IMPROVING = { id: "Membaik", en: "Improving" };
function healthOf(condition) {
  const c = (condition || "").toLowerCase();
  if (c === "healthy") return "hijau";
  if (c === "minor" || c === "minor_issue") return "kuning";
  if (c === "emergency") return "merah";
  return null;
}
var RANK = { hijau: 0, kuning: 1, merah: 2 };
var worstHealth = (a, b) => !a ? b : !b ? a : RANK[a] >= RANK[b] ? a : b;

// src/shared/actions.ts
var ACTIONS = [
  "canker_treatment",
  "fungicide",
  "insecticide",
  "trunk_injection",
  "fertilizer",
  "foliar_feed",
  "drench",
  "pruning",
  "sanitation",
  "bagging",
  "fruit_thinning",
  "pollination",
  "fruit_tying",
  "weeding",
  "irrigation",
  "mulching",
  "harvest",
  "other"
];
var isAction = (s) => typeof s === "string" && ACTIONS.includes(s);
var ACTION_INFO = {
  canker_treatment: { label: { id: "Kerok & oles batang", en: "Scrape & paint canker" }, kind: "treatment" },
  fungicide: { label: { id: "Semprot fungisida", en: "Fungicide spray" }, kind: "treatment" },
  insecticide: { label: { id: "Semprot insektisida", en: "Insecticide spray" }, kind: "treatment" },
  trunk_injection: { label: { id: "Infus batang", en: "Trunk injection" }, kind: "treatment" },
  fertilizer: { label: { id: "Pemupukan", en: "Fertiliser" }, kind: "care" },
  foliar_feed: { label: { id: "Pupuk daun", en: "Foliar feed" }, kind: "care" },
  drench: { label: { id: "Kocor", en: "Soil drench" }, kind: "care" },
  pruning: { label: { id: "Pemangkasan", en: "Pruning" }, kind: "care" },
  sanitation: { label: { id: "Buang bagian sakit / buah busuk", en: "Removed diseased parts / rotten fruit" }, kind: "treatment" },
  bagging: { label: { id: "Brongsong buah", en: "Fruit bagging" }, kind: "care" },
  fruit_thinning: { label: { id: "Buang buah berlebih", en: "Fruit thinning" }, kind: "care" },
  pollination: { label: { id: "Penyerbukan tangan", en: "Hand pollination" }, kind: "care" },
  fruit_tying: { label: { id: "Ikat tangkai buah", en: "Fruit tying" }, kind: "care" },
  weeding: { label: { id: "Penyiangan", en: "Weeding" }, kind: "care" },
  irrigation: { label: { id: "Penyiraman", en: "Watering" }, kind: "care" },
  mulching: { label: { id: "Mulsa / bahan organik", en: "Mulch / organic matter" }, kind: "care" },
  harvest: { label: { id: "Panen", en: "Harvest" }, kind: "care" },
  other: { label: { id: "Pekerjaan lain", en: "Other work" }, kind: "care" }
};
var TREATMENT_WORDS = {
  canker_treatment: ["kerok", "dikerok", "dikeroki", "kerokan", "mengerok", "kikis", "dikikis", "mengikis", "oles", "dioles", "diolesi", "olesi", "mengoles", "mengolesi", "pengolesan", "pasta", "bubur bordo", "bordo", "labur", "dilabur"],
  fungicide: ["fungisida", "ridomil", "antracol", "dithane", "mankozeb", "mancozeb", "metalaksil", "aliette", "fosetil", "amistar", "nordox", "kocide", "agrifos", "fosfit"],
  insecticide: ["insektisida", "confidor", "imidakloprid", "imidacloprid", "abamektin", "abamectin", "decis", "curacron", "regent", "furadan", "karbofuran", "lannate", "marshal"],
  trunk_injection: ["injeksi", "diinjeksi", "infus", "diinfus", "suntik", "disuntik"],
  sanitation: ["dipotong", "dipangkas", "dibuang", "dibakar", "dimusnahkan"]
};
var TREATMENT_PRODUCTS = ["ridomil", "antracol", "dithane", "aliette", "amistar", "nordox", "kocide", "agrifos", "confidor", "decis", "curacron", "regent", "furadan", "lannate", "marshal"];
var TREATS = {
  canker_treatment: ["phytophthora_canker", "stem_fungus"],
  fungicide: ["phytophthora_canker", "stem_fungus", "leaf_blight", "fruit_drop"],
  insecticide: ["whitefly", "borer"],
  trunk_injection: ["phytophthora_canker", "stem_fungus", "borer"],
  sanitation: ["stem_fungus", "leaf_blight", "phytophthora_canker", "borer"]
};
var SEASON_TASK_OF = {
  pollination: "hand_pollination",
  fruit_thinning: "fruit_thinning",
  bagging: "bagging",
  fruit_tying: "fruit_tying"
};
var CASE_STATUSES = ["open", "treated", "improving", "worse", "resolved"];
var CASE_STATUS_INFO = {
  open: { label: { id: "Belum ditangani", en: "Not treated yet" }, tone: "warn" },
  treated: { label: { id: "Sudah dirawat", en: "Treated" }, tone: "info" },
  improving: { label: { id: "Membaik", en: "Improving" }, tone: "good" },
  worse: { label: { id: "Memburuk", en: "Getting worse" }, tone: "danger" },
  resolved: { label: { id: "Selesai", en: "Solved" }, tone: "done" }
};
var CASE_EVENTS = ["seen", "treated", "checked", "improving", "worse", "resolved", "reopened"];
var CASE_EVENT_INFO = {
  seen: { label: { id: "Terlihat", en: "Seen" } },
  treated: { label: { id: "Dirawat", en: "Treated" } },
  checked: { label: { id: "Dicek, sama", en: "Checked, same" } },
  improving: { label: { id: "Membaik", en: "Improving" } },
  worse: { label: { id: "Memburuk", en: "Worse" } },
  resolved: { label: { id: "Selesai", en: "Solved" } },
  reopened: { label: { id: "Dibuka lagi", en: "Reopened" } }
};
var CASE_UPDATES = ["treated", "improving", "same", "worse", "resolved"];
var RECHECK_DAYS = 7;

// src/shared/triage.ts
var TRIAGE_RULES_VERSION = "rules-2";
var NEGATIONS = ["tidak", "tak", "tdk", "bukan", "bkn", "belum", "blm", "tanpa", "gak", "nggak", "ngga", "ga", "gk", "enggak", "engga", "ndak", "nda", "jangan"];
var FINE_NEGATIONS = [...NEGATIONS, "kurang", "agak"];
var URGENT = ["darurat", "parah", "sekarat", "hampir mati", "pohon mati", "mati total", "sudah mati", "tumbang", "roboh", "=sos"];
var FINE = ["sehat", "aman", "bagus", "normal", "=baik", "oke", "=ok"];
var BETTER = ["membaik", "mulai baik", "sudah baik", "lebih baik", "pulih", "sembuh"];
var FILLER = ["ada", "terlihat", "kelihatan", "keliatan", "tampak", "nampak", "ditemukan", "ketemu", "terdapat", "muncul", "lagi", "terlalu", "begitu", "pernah", "sama", "sekali", "juga"];
function negatedAt(text, at, negations) {
  const before = text.slice(Math.max(0, at - 60), at);
  const phrase = before.split(/[.,;]/).pop() || "";
  const words = phrase.trim().split(" ").filter(Boolean).slice(-3).reverse();
  for (const w of words) {
    if (negations.includes(w)) return true;
    if (!FILLER.includes(w)) return false;
  }
  return false;
}
function matches(text, keywords, negations = NEGATIONS) {
  return keywords.filter((kw) => wordHits(text, kw).some((at) => !negatedAt(text, at, negations))).map((k) => k.replace(/^=/, ""));
}
function negatedOnly(text, keywords, negations) {
  return keywords.some((kw) => {
    const hits = wordHits(text, kw);
    return hits.length > 0 && hits.every((at) => negatedAt(text, at, negations));
  });
}
var UNIT_WORDS = [
  ["fruit", ["buah", "butir"]],
  ["clusters", ["bonggol", "tandan", "kelompok bunga"]],
  ["branches", ["dahan", "cabang"]],
  ["mm", ["mm", "milimeter"]]
];
function findNumbers(text) {
  const out = [];
  const re = /(\d+(?:[.,]\d+)?)/g;
  let m;
  while (m = re.exec(text)) {
    const value = Number(m[1].replace(",", "."));
    if (!Number.isFinite(value)) continue;
    const after = text.slice(m.index + m[1].length, m.index + m[1].length + 18).trim();
    const before = text.slice(Math.max(0, m.index - 18), m.index).trim();
    let kind;
    for (const [k, words] of UNIT_WORDS) {
      if (words.some((w) => after.startsWith(w) || before.endsWith(w) || before.endsWith(`${w} :`) || before.endsWith(`${w}:`))) {
        kind = k;
        break;
      }
    }
    const evidence = `${before.split(" ").slice(-1)[0] || ""} ${m[1]} ${after.split(" ")[0] || ""}`.trim();
    out.push(kind ? { value, kind, evidence } : { value, evidence });
  }
  return out;
}
function triageText(raw) {
  const text = normalize((raw || "").replace(/[\r\n!?]+/g, ". "));
  const stageHits = FARM_STAGES.flatMap((code) => matches(text, FARM_STAGE_INFO[code].keywords).map((kw) => ({ code, kw })));
  stageHits.sort((a, b) => b.kw.length - a.kw.length);
  const best = stageHits[0];
  const distinct = new Set(stageHits.filter((h) => !best || !best.kw.includes(h.kw)).map((h) => h.code));
  const stage = best ? { code: best.code, confidence: distinct.size > 1 ? 0.4 : 0.6, evidence: best.kw } : void 0;
  const issueHits = ISSUES.flatMap((code) => matches(text, ISSUE_INFO[code].keywords).map((kw) => ({ code, kw })));
  const kept = issueHits.filter((h) => !issueHits.some((o) => o.code !== h.code && o.kw.length > h.kw.length && o.kw.includes(h.kw)));
  const issues = [];
  for (const h of kept) {
    if (!issues.some((i) => i.code === h.code)) issues.push({ code: h.code, confidence: 0.6, evidence: h.kw });
  }
  const improving = matches(text, BETTER).length > 0;
  let health;
  for (const i of issues) health = worstHealth(health, ISSUE_INFO[i.code].health);
  const notFine = negatedOnly(text, FINE, FINE_NEGATIONS);
  if (notFine) health = worstHealth(health, "kuning");
  const danger = matches(text, URGENT).length > 0;
  const urgent = danger && !improving;
  if (danger) health = "merah";
  if (!health && matches(text, FINE, FINE_NEGATIONS).length) health = "hijau";
  const numbers = findNumbers(text);
  const needsReview = !(health === "hijau" && issues.length === 0);
  const out = { source: "rules", version: TRIAGE_RULES_VERSION, issues, improving, urgent, numbers, needsReview };
  if (stage) out.stage = stage;
  if (health) out.health = health;
  return out;
}
var NOT_DONE = [...NEGATIONS, "perlu", "harus", "sebaiknya", "segera", "disarankan", "butuh", "akan", "rencana", "nanti", "mau", "jika", "kalau"];
function treatmentsInText(raw, issues) {
  const text = normalize((raw || "").replace(/[\r\n!?]+/g, ". "));
  const done = (kw) => wordHits(text, kw).some((at) => {
    const phrase = text.slice(Math.max(0, at - 80), at).split(/[.,;]/).pop() || "";
    return !phrase.split(" ").some((w) => NOT_DONE.includes(w));
  });
  const phraseOf = (kw) => {
    const at = wordHits(text, kw)[0];
    const start = Math.max(text.lastIndexOf(".", at), text.lastIndexOf(",", at), text.lastIndexOf(";", at)) + 1;
    const ends = [".", ",", ";"].map((p) => text.indexOf(p, at)).filter((i) => i >= 0);
    return text.slice(start, ends.length ? Math.min(...ends) : text.length).trim().slice(0, 120);
  };
  const found = /* @__PURE__ */ new Map();
  for (const [type, words] of Object.entries(TREATMENT_WORDS)) {
    const kw = words.find(done);
    if (kw) found.set(type, phraseOf(kw));
  }
  if (found.has("canker_treatment")) found.delete("fungicide");
  const product = TREATMENT_PRODUCTS.find(done);
  const out = [];
  for (const [type, evidence] of found) {
    for (const issue of issues) {
      if (!(TREATS[type] || []).includes(issue)) continue;
      const a = { type, issue, evidence };
      if (product && type !== "sanitation") a.product = product[0].toUpperCase() + product.slice(1);
      out.push(a);
    }
  }
  return out;
}
function workerReply(t) {
  const parts = [];
  if (t.stage) parts.push(`Tahap: ${FARM_STAGE_INFO[t.stage.code].label.id}.`);
  if (t.issues.length) {
    const first = ISSUE_INFO[t.issues[0].code];
    parts.push(`Kemungkinan: ${t.issues.map((i) => ISSUE_INFO[i.code].label.id).join(", ")}.`);
    parts.push(first.nextStep.id);
  } else if (t.health === "hijau") {
    parts.push("Terima kasih, pohon terlihat sehat.");
  }
  if (t.health && t.health !== "hijau") parts.push(`Status: ${HEALTH_INFO[t.health].label.id}${t.improving ? " (membaik)" : ""}.`);
  parts.push("Admin akan cek laporan ini.");
  return parts.join(" ");
}

// src/shared/labels.ts
var DEFAULT_LABEL_RULES = {
  batang: { skipMax: 20, lowMax: 37, midMax: 55 },
  tajuk: { lowMax: 339, midMax: 549 },
  est: { skipMax: 1, lowMax: 14, midMax: 47 },
  fruitset: { lowMax: 5, midMax: 11 },
  dose: { fruiting: { low: 0.5, mid: 0.75, high: 1 }, vegetative: { high: 1, other: 0.5 }, young: 1, unit: "" },
  products: { fruiting: "NPK Perfect", vegetative: "YM Winner", young: "YM Winner" },
  confirmed: false
};
var band = (v, lowMax, midMax) => v === void 0 || !Number.isFinite(v) ? void 0 : v <= lowMax ? "low" : v <= midMax ? "mid" : "high";
function labelBatang(girth, r = DEFAULT_LABEL_RULES) {
  if (girth === void 0 || !Number.isFinite(girth)) return void 0;
  return girth <= r.batang.skipMax ? "skip" : band(girth, r.batang.lowMax, r.batang.midMax);
}
var labelTajuk = (canopy, r = DEFAULT_LABEL_RULES) => band(canopy, r.tajuk.lowMax, r.tajuk.midMax);
function labelEst(est, r = DEFAULT_LABEL_RULES) {
  if (est === void 0 || !Number.isFinite(est)) return void 0;
  return est <= r.est.skipMax ? "skip" : band(est, r.est.lowMax, r.est.midMax);
}
function labelFruitset(fruit, r = DEFAULT_LABEL_RULES) {
  if (fruit === void 0 || !Number.isFinite(fruit)) return void 0;
  return fruit <= 0 ? "skip" : band(fruit, r.fruitset.lowMax, r.fruitset.midMax);
}
function doseSuggestion(x, r = DEFAULT_LABEL_RULES) {
  if (x.fruitset && x.fruitset !== "skip") return { product: r.products.fruiting, dose: r.dose.fruiting[x.fruitset] };
  if (x.batang === "skip") return { product: r.products.young, dose: r.dose.young };
  if (x.tajuk) return { product: r.products.vegetative, dose: x.tajuk === "high" ? r.dose.vegetative.high : r.dose.vegetative.other };
  return void 0;
}
function mergeLabelRules(stored) {
  const d = DEFAULT_LABEL_RULES;
  const s = stored && typeof stored === "object" ? stored : {};
  const n = (v, fallback) => typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : fallback;
  const str = (v, fallback) => typeof v === "string" ? v.trim().slice(0, 60) : fallback;
  const pick = (src, def) => {
    const o = src && typeof src === "object" ? src : {};
    return Object.fromEntries(Object.entries(def).map(([k, v]) => [k, n(o[k], v)]));
  };
  const dose = s.dose && typeof s.dose === "object" ? s.dose : {};
  const products = s.products && typeof s.products === "object" ? s.products : {};
  return {
    batang: pick(s.batang, d.batang),
    tajuk: pick(s.tajuk, d.tajuk),
    est: pick(s.est, d.est),
    fruitset: pick(s.fruitset, d.fruitset),
    dose: {
      fruiting: pick(dose.fruiting, d.dose.fruiting),
      vegetative: pick(dose.vegetative, d.dose.vegetative),
      young: n(dose.young, d.dose.young),
      unit: str(dose.unit, d.dose.unit)
    },
    products: {
      fruiting: str(products.fruiting, d.products.fruiting) || d.products.fruiting,
      vegetative: str(products.vegetative, d.products.vegetative) || d.products.vegetative,
      young: str(products.young, d.products.young) || d.products.young
    },
    confirmed: s.confirmed === true
  };
}
function checkLabelRules(r) {
  const out = [];
  const order2 = (name, ...v) => {
    for (let i = 1; i < v.length; i++) if (!(v[i] > v[i - 1])) return out.push({ key: "rules.err.order", vars: { name } });
  };
  order2("batang", r.batang.skipMax, r.batang.lowMax, r.batang.midMax);
  order2("tajuk", r.tajuk.lowMax, r.tajuk.midMax);
  order2("est", r.est.skipMax, r.est.lowMax, r.est.midMax);
  order2("fruitset", 0, r.fruitset.lowMax, r.fruitset.midMax);
  const doses = [r.dose.fruiting.low, r.dose.fruiting.mid, r.dose.fruiting.high, r.dose.vegetative.high, r.dose.vegetative.other, r.dose.young];
  if (doses.some((x) => !Number.isFinite(x) || x < 0 || x > 100)) out.push({ key: "rules.err.dose" });
  if (!r.products.fruiting.trim() || !r.products.vegetative.trim() || !r.products.young.trim()) out.push({ key: "rules.err.product" });
  if (r.confirmed && !r.dose.unit.trim()) out.push({ key: "rules.err.unit" });
  return out;
}

// src/shared/crop.ts
var FRUIT_STAGES = ["set", "kept", "onTree"];
var RANK2 = { clusters: 0, set: 1, kept: 2, onTree: 3 };
function dayTotal(counts) {
  const perSeason = /* @__PURE__ */ new Map();
  for (const c of counts) {
    const p = perSeason.get(c.season);
    if (!p || (RANK2[c.stage] ?? 0) > (RANK2[p.stage] ?? 0)) perSeason.set(c.season, c);
  }
  let n = 0;
  perSeason.forEach((c) => n += c.count);
  return n;
}
function lastFruitCount(counts, waveDates) {
  const waves = new Set(waveDates);
  const fruit = counts.filter((c) => waves.has(c.season) && FRUIT_STAGES.includes(c.stage));
  if (!fruit.length) return void 0;
  const date = fruit.reduce((d, c) => c.date > d ? c.date : d, "");
  return { date, count: dayTotal(fruit.filter((c) => c.date === date)) };
}
function fruitRemaining(counts, harvests, waveDates, treeEstimate) {
  let last = lastFruitCount(counts, waveDates);
  if (!last && treeEstimate?.date && waveDates.length) {
    const start = [...waveDates].sort()[0];
    const n = Number(treeEstimate.count);
    if (treeEstimate.date >= start && Number.isFinite(n) && n > 0) last = { count: n, date: treeEstimate.date };
  }
  if (!last) return void 0;
  const from = last.date;
  const picked = harvests.filter((h) => h.date > from).reduce((n, h) => n + (h.fruits || 0), 0);
  return Math.max(0, last.count - picked);
}

// src/shared/photos.ts
var PHOTO_SIZES = {
  full: { max: 1600, quality: 75 },
  medium: { max: 900, quality: 72 },
  thumb: { square: 320, quality: 70 }
};
var PHOTO_CACHE_CONTROL = "public, max-age=31536000, immutable";

// src/shared/stock.ts
var STOCK_UNITS = ["kg", "gr", "ltr", "ml"];
var KIND = {
  kg: { base: "gr", factor: 1e3 },
  gr: { base: "gr", factor: 1 },
  ltr: { base: "ml", factor: 1e3 },
  ml: { base: "ml", factor: 1 }
};
function normalizeUnit(u) {
  const s = String(u || "").trim().toLowerCase().replace(/\.$/, "");
  if (!s) return void 0;
  if (["kg", "kilo", "kilogram", "kgs"].includes(s)) return "kg";
  if (["g", "gr", "gram", "grm", "grams"].includes(s)) return "gr";
  if (["l", "lt", "ltr", "liter", "litre", "liters"].includes(s)) return "ltr";
  if (["ml", "cc", "mili", "mililiter"].includes(s)) return "ml";
  if (["sak", "karung", "zak", "bag", "botol", "bungkus", "bks", "pack", "pak", "kemasan", "pcs", "pc", "buah", "kaleng", "dus", "box", "jerigen", "sachet", "saset"].includes(s)) return "pack";
  return void 0;
}
function toItemUnit(qty, unit, item) {
  if (!(qty >= 0)) return void 0;
  const u = normalizeUnit(unit) || item.unit;
  if (u === "pack") return item.pack ? round(qty * item.pack) : void 0;
  const from = KIND[u];
  const to = KIND[item.unit];
  if (!from || !to || from.base !== to.base) return void 0;
  return round(qty * from.factor / to.factor);
}
function packFromName(name, unit) {
  const m = String(name).match(/\((\d+(?:[.,]\d+)?)\s*(kg|gr|g|ltr|l|ml)\)/i);
  if (!m) return void 0;
  return toItemUnit(Number(m[1].replace(",", ".")), m[2], { unit });
}
var round = (n) => Math.round(n * 1e3) / 1e3;
var byTime = (a, b) => a.date.localeCompare(b.date) || String(a.at || "").localeCompare(String(b.at || ""));
function stockBalances(moves) {
  const out = /* @__PURE__ */ new Map();
  for (const m of [...moves].sort(byTime)) {
    const b = out.get(m.itemId) || { balance: 0 };
    const q = Number(m.qty) || 0;
    if (m.type === "count") {
      b.balance = q;
      b.since = m.date;
      b.counted = q;
    } else b.balance += m.type === "in" ? q : -q;
    b.balance = round(b.balance);
    b.last = m;
    out.set(m.itemId, b);
  }
  return out;
}
function stockLevel(item, balance) {
  if (balance <= 0) return "out";
  const min = item.min ?? item.pack ?? 0;
  return balance < min ? "low" : "ok";
}
function stockQty(qty, item, locale = "id") {
  const f = (n) => n.toLocaleString(locale === "id" ? "id-ID" : "en-US", { maximumFractionDigits: 2 });
  const packs = item.pack && item.pack > 1 && qty > 0 ? qty / item.pack : 0;
  const packWord = locale === "id" ? "kemasan" : "packs";
  return `${f(qty)} ${item.unit}${packs && Math.abs(packs - Math.round(packs * 10) / 10) < 1e-9 ? ` (${f(packs)} ${packWord})` : packs ? ` (${f(Math.round(packs * 10) / 10)} ${packWord})` : ""}`;
}
function newItemId(items, section) {
  const letter = (section.trim()[0] || "X").toUpperCase();
  let no = Math.max(0, ...items.filter((i) => (i.section || "") === section).map((i) => i.no || 0)) + 1;
  const ids = new Set(items.map((i) => i.id));
  const idOf = (n) => `${letter}${String(n).padStart(2, "0")}`;
  while (ids.has(idOf(no))) no++;
  return { id: idOf(no), no, order: letter.charCodeAt(0) * 1e3 + no };
}

// src/shared/priceFlags.ts
var MOVE_PCT = 15;
var FIXED_PCT = 2;
var FLIP_PCT = 5;
var HISTORY_DAYS = 56;
var vendorKey = (name) => String(name || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
var normVariety = (x) => String(x || "").toLowerCase().replace(/^durian\s+/, "").replace(/[^a-z0-9]/g, "");
var local = (p) => !p.origin || /^lokal|^local|^indonesia/i.test(p.origin);
function perKg(p) {
  if (p.pricePerKg) return p.pricePerKg;
  if (p.unit === "kg") return p.price;
  return void 0;
}
function regularPerKg(p) {
  const type = p.priceType || "regular";
  const v = perKg(p);
  if (!v) return void 0;
  if (type === "regular") return v;
  if (type === "promo" && p.listPrice && p.listPrice > p.price) return Math.round(v * p.listPrice / p.price);
  return void 0;
}
var who = (p) => vendorKey(p.vendor) || String(p.vendorPhone || "");
var productKey = (p) => [who(p), p.varietyCode || normVariety(p.variety), p.form || "utuh", local(p) ? "" : normVariety(p.origin), p.condition || "", String(p.grade || "").toLowerCase()].join("|");
var varietyOf = (p) => p.varietyCode || normVariety(p.variety);
function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
var counted = (h) => !(h.flag?.reasons?.length && !h.checked) && regularPerKg(h) !== void 0;
function priceFlags(p, history, batch = [], fixed = /* @__PURE__ */ new Set()) {
  if (p.category === "olahan") return [];
  const v = regularPerKg(p);
  if (!v) return [];
  const out = [];
  const since = addDaysIso(p.date, -HISTORY_DAYS);
  const recent = history.filter((h) => h.date >= since && h.date <= p.date && (!p.id || h.id !== p.id) && h !== p && h.category !== "olahan" && counted(h));
  const own = recent.filter((h) => productKey(h) === productKey(p)).map((h) => regularPerKg(h));
  if (own.length) {
    const usual = median(own);
    const pct = Math.round((v / usual - 1) * 100);
    if (fixed.has(vendorKey(p.vendor)) && Math.abs(pct) >= FIXED_PCT) out.push({ code: "fixedVendor", pct, usual: Math.round(usual) });
    else if (Math.abs(pct) >= MOVE_PCT) out.push({ code: "vendorMove", pct, usual: Math.round(usual) });
  }
  const mine = varietyOf(p);
  if (mine && local(p) && !p.condition) {
    const marketOf = (variety) => {
      const xs = recent.filter((h) => varietyOf(h) === variety && (h.form || "utuh") === (p.form || "utuh") && local(h) && !h.condition).map((h) => regularPerKg(h));
      return xs.length >= 2 ? median(xs) : void 0;
    };
    const usualMine = marketOf(mine);
    if (usualMine)
      for (const o of batch) {
        if (o === p || varietyOf(o) === mine || (o.form || "utuh") !== (p.form || "utuh") || !local(o) || o.condition || who(o) !== who(p)) continue;
        const vo = regularPerKg(o);
        const usualOther = marketOf(varietyOf(o));
        if (vo && usualOther && usualMine >= usualOther * (1 + FLIP_PCT / 100) && v < vo) {
          out.push({ code: "orderFlip", below: o.variety || varietyOf(o) });
          break;
        }
      }
  }
  return out;
}
function addDaysIso(date, days) {
  const d = /* @__PURE__ */ new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// src/shared/harvestWindow.ts
var FAIL_REASONS = ["pucat", "belang", "tidakManis", "pahit", "berair", "mentah", "lewatMatang", "busuk", "dagingTipis"];
var REASON_RIPENESS = { mentah: "kurang", pucat: "kurang", lewatMatang: "lewat", berair: "lewat" };
var SEASON_GAP_DAYS = 60;
var WEEK = 7;
var MIN_OUTCOMES = 15;
var MAX_BAD = 0.25;
var day = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 864e5);
function seasonStart(date, pickDays) {
  const days = [...new Set(pickDays.filter((d) => d <= date))].sort();
  let start = date;
  for (let i = days.length - 1; i >= 0; i--) {
    if (day(start) - day(days[i]) > SEASON_GAP_DAYS) break;
    start = days[i];
  }
  return start;
}
var seasonDay = (date, pickDays) => day(date) - day(seasonStart(date, pickDays)) + 1;
var shelfDays = (pickDate, openedDate) => pickDate && openedDate ? Math.max(0, day(openedDate) - day(pickDate)) : void 0;
function windowStats(outcomes) {
  const byVariety = /* @__PURE__ */ new Map();
  for (const o of outcomes) if (o.variety) byVariety.set(o.variety, [...byVariety.get(o.variety) || [], o]);
  return [...byVariety.entries()].map(([variety, list]) => {
    const max = Math.max(...list.map((o) => Math.ceil(o.seasonDay / WEEK)));
    const weeks = Array.from({ length: max }, (_, i) => {
      const inWeek = list.filter((o) => Math.ceil(o.seasonDay / WEEK) === i + 1);
      return { week: i + 1, n: inWeek.length, bad: inWeek.filter((o) => o.bad).length };
    });
    const shelfOf = (s) => s === void 0 ? void 0 : s <= 1 ? "0-1" : s <= 3 ? "2-3" : "4+";
    const shelf = ["0-1", "2-3", "4+"].map((label) => {
      const inBin = list.filter((o) => shelfOf(o.shelfDays) === label);
      return { label, n: inBin.length, bad: inBin.filter((o) => o.bad).length };
    });
    return { variety, weeks, shelf, n: list.length, bad: list.filter((o) => o.bad).length, window: goodWindow(weeks, list.length) };
  }).sort((a, b) => b.n - a.n);
}
function goodWindow(weeks, n) {
  if (n < MIN_OUTCOMES) return null;
  let best = null;
  let start = null;
  let last = null;
  const close = () => {
    if (start !== null && last !== null && (!best || last - start > best[1] - best[0])) best = [start, last];
  };
  for (const w of weeks) {
    if (w.n < 2) continue;
    if (w.bad / w.n <= MAX_BAD) {
      if (start === null) start = w.week;
      last = w.week;
    } else {
      close();
      start = last = null;
    }
  }
  close();
  if (!best) return null;
  const [a, b] = best;
  return { from: (a - 1) * WEEK + 1, to: b * WEEK };
}
function outsideWindow(seasonDayOfPick, w) {
  if (!w) return null;
  if (seasonDayOfPick < w.from) return "early";
  if (seasonDayOfPick > w.to) return "late";
  return null;
}
function fruitOutcomes(harvests, variantOf, gradeOf, feedback) {
  const pickDays = /* @__PURE__ */ new Map();
  for (const h of harvests) pickDays.set(h.treeId, [...pickDays.get(h.treeId) || [], h.date]);
  const failed = new Map(feedback.filter((f) => f.fruitKey).map((f) => [f.fruitKey, f]));
  const out = [];
  for (const h of harvests)
    (h.items || []).forEach((_, i) => {
      const variety = variantOf(h.treeId);
      if (!variety) return;
      const sd = seasonDay(h.date, pickDays.get(h.treeId) || []);
      const fb = failed.get(`${h.id}/${i}`);
      if (fb) return out.push({ variety, seasonDay: sd, bad: true, shelfDays: shelfDays(h.date, fb.openedDate) });
      const g = gradeOf(`${h.id}-${i}`);
      if (g && g !== "ungraded") out.push({ variety, seasonDay: sd, bad: g === "low" });
    });
  return out;
}
function treeKpi(treeId, harvests, isGraded, feedback) {
  const mine = harvests.filter((h) => h.treeId === treeId);
  const days = mine.map((h) => h.date);
  const lastPick = [...days].sort().pop();
  const since = lastPick ? seasonStart(lastPick, days) : void 0;
  const season = mine.filter((h) => since && h.date >= since);
  let picked = 0;
  let graded = 0;
  for (const h of season)
    (h.items || []).forEach((_, i) => {
      picked++;
      if (isGraded(`${h.id}-${i}`)) graded++;
    });
  const fails = feedback.filter((f) => f.treeId === treeId && (!since || (f.pickDate || f.openedDate) >= since)).sort((a, b) => (b.openedDate || "").localeCompare(a.openedDate || ""));
  const rate = picked ? fails.length / picked : void 0;
  return { since, picked, graded, failed: fails.length, rate, recheck: fails.length >= 2 && (rate ?? 1) >= 0.2, last: fails[0] };
}

// src/shared/treeOrder.ts
var compareTreeIds = (a, b) => String(a || "").localeCompare(String(b || ""), void 0, { numeric: true, sensitivity: "base" });

// src/shared/storeStock.ts
var STORE_LOCS = ["toko", "puri"];
var STORE_CATS = ["fresh", "frozen", "dessert"];
var STORE_ITEMS = {
  fresh: ["MK", "BT", "BW", "MSM", "ST", "MTH", "MTG", "PLG"],
  frozen: ["MK", "BT", "BW", "MSM", "ST", "MTH", "PLG"],
  dessert: ["Mochi", "Kopi", "Mini", "Choco", "Regal"]
};
var STORE_KINDS = ["masuk", "kendor", "laku", "promo", "produksi", "reject", "pindah", "opname"];
var STORE_FLOWS = ["masuk", "kendor", "laku", "promo", "produksi", "reject"];
var SIGN = { masuk: 1, kendor: 1, laku: -1, promo: -1, produksi: -1, reject: -1, pindah: 0, opname: 0 };
var STORE_TARGET = { MK: 5, BT: 5, BW: 3 };
var storeKey = (loc, cat, item) => `${loc}/${cat}/${item}`;
var order = (a, b) => a.date.localeCompare(b.date) || String(a.at || "").localeCompare(String(b.at || ""));
function effects(m) {
  if (m.kind === "pindah") return [[storeKey("puri", m.cat, m.item), -m.qty], [storeKey("toko", m.cat, m.item), m.qty]];
  return [[storeKey(m.loc, m.cat, m.item), SIGN[m.kind] * m.qty]];
}
var zero = () => ({ masuk: 0, kendor: 0, laku: 0, promo: 0, produksi: 0, reject: 0, pindah: 0, opname: 0 });
function storeBoard(moves, date) {
  const bal = /* @__PURE__ */ new Map();
  const rows = /* @__PURE__ */ new Map();
  const flowed = /* @__PURE__ */ new Set();
  const known = /* @__PURE__ */ new Set();
  const row = (k) => {
    let r = rows.get(k);
    if (!r) {
      const [loc, cat, item] = k.split("/");
      r = { loc, cat, item, awal: bal.get(k) || 0, flows: zero(), diff: 0, counted: false, akhir: 0 };
      rows.set(k, r);
    }
    return r;
  };
  for (const m of [...moves].sort(order)) {
    if (m.date > date) break;
    const today = m.date === date;
    if (m.kind === "opname") {
      const k = storeKey(m.loc, m.cat, m.item);
      if (today) {
        const r = row(k);
        if (known.has(k)) r.diff += m.qty - (bal.get(k) || 0);
        r.counted = true;
        if (!flowed.has(k)) r.awal = m.qty;
      }
      bal.set(k, m.qty);
      known.add(k);
      continue;
    }
    for (const [k, d] of effects(m)) {
      known.add(k);
      if (today) {
        const r = row(k);
        if (m.kind === "pindah") r.flows[k.startsWith("toko/") ? "masuk" : "pindah"] += m.qty;
        else r.flows[m.kind] += m.qty;
        flowed.add(k);
      }
      bal.set(k, (bal.get(k) || 0) + d);
    }
  }
  for (const [k, b] of bal) if (b && !rows.has(k)) row(k);
  for (const [k, r] of rows) r.akhir = bal.get(k) || 0;
  return rows;
}
function storeBalances(moves) {
  const bal = /* @__PURE__ */ new Map();
  for (const m of [...moves].sort(order)) {
    if (m.kind === "opname") bal.set(storeKey(m.loc, m.cat, m.item), m.qty);
    else for (const [k, d] of effects(m)) bal.set(k, (bal.get(k) || 0) + d);
  }
  return bal;
}
var KIND_WORDS = [
  [/^(laku|jual|terjual|sales?)$/i, "laku"],
  [/^(masuk|datang|terima)$/i, "masuk"],
  [/^(kendor|unripe|matang)$/i, "kendor"],
  [/^(promo|free|gratis|konten|ig|tt)$/i, "promo"],
  [/^(produksi|kp|k\/p|kupas|paste)$/i, "produksi"],
  [/^(reject|gagal|busuk|buang|retur)$/i, "reject"],
  [/^(pindah|ambil)$/i, "pindah"],
  [/^(opname|stok|stock|sisa|hitung)$/i, "opname"]
];
var CAT_WORDS = [
  [/^(fresh|segar|utuh)$/i, "fresh"],
  [/^(frozen|beku)$/i, "frozen"],
  [/^(dessert|desserts|kue)$/i, "dessert"]
];
var ITEM_ALIASES = {
  OC: "BT",
  OCHEE: "BT",
  BLACKTHORN: "BT",
  MUSANGKING: "MK",
  BAWOR: "BW",
  MASMUAR: "MSM",
  MM: "MSM",
  TEMBAGA: "ST",
  MATAHARI: "MTH",
  MH: "MTH",
  MONTONG: "MTG",
  MT: "MTG",
  PELANGI: "PLG",
  PL: "PLG",
  CAKE: "Regal",
  REGAL: "Regal",
  MOCHI: "Mochi",
  KOPI: "Kopi",
  COFFEE: "Kopi",
  MINI: "Mini",
  CHOCO: "Choco",
  COKLAT: "Choco"
};
function itemOf(word, cat = "fresh") {
  const w = word.toUpperCase();
  const all = STORE_ITEMS[cat];
  const hit = all.find((i) => i.toUpperCase() === w) || ITEM_ALIASES[w] && all.find((i) => i === ITEM_ALIASES[w]);
  return hit;
}
function parseStoreText(text) {
  const t = String(text || "").trim();
  const m = t.match(/^toko\b[:\s]*([\s\S]*)$/i);
  if (!m) return null;
  const out = { lines: [], unread: [] };
  let kind;
  for (const rawLine of m[1].split(/\n+/)) {
    let cat = "fresh";
    let loc = "toko";
    const tokens = rawLine.replace(/[,;:=]+/g, " ").replace(/([a-z])(\d)/gi, "$1 $2").replace(/(\d)([a-z])/gi, "$1 $2").split(/\s+/).filter(Boolean).filter((w) => !/^(butir|bh|buah|pcs|pack|pak|box)$/i.test(w));
    let pendingQty;
    let pendingItem;
    for (const w of tokens) {
      const k = KIND_WORDS.find(([re]) => re.test(w))?.[1];
      if (k) {
        kind = k;
        continue;
      }
      const c = CAT_WORDS.find(([re]) => re.test(w))?.[1];
      if (c) {
        cat = c;
        continue;
      }
      if (/^puri$/i.test(w)) {
        loc = "puri";
        continue;
      }
      if (/^(di|ke|dari|toko)$/i.test(w)) continue;
      if (/^\d+([.,]\d+)?$/.test(w)) {
        const n = Number(w.replace(",", "."));
        if (pendingItem && kind) {
          out.lines.push({ kind, cat, loc, item: pendingItem, qty: n });
          pendingItem = void 0;
        } else pendingQty = n;
        continue;
      }
      const item = itemOf(w, cat);
      if (item) {
        if (pendingQty !== void 0 && kind) {
          out.lines.push({ kind, cat, loc, item, qty: pendingQty });
          pendingQty = void 0;
        } else pendingItem = item;
        continue;
      }
      out.unread.push(w);
    }
    if (pendingItem) out.unread.push(`${pendingItem} (berapa?)`);
  }
  return out;
}

// src/shared/storeDeliveries.ts
var FARM_NAME = "Kebun AVINA";
var round2 = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
function farmItem(variant) {
  const v = String(variant || "").toUpperCase().replace(/[\s-]+/g, "_");
  if (v === "OC") return "BT";
  if (v.startsWith("ST")) return "ST";
  return itemOf(v) || ITEM_ALIASES[v] || v || "?";
}
function parseSku(sku) {
  const words = String(sku || "").trim().split(/\s+/).filter(Boolean);
  const item = words.length ? itemOf(words[0]) || farmItem(words[0]) : "?";
  const rest = words.slice(1);
  const g = rest.find((w) => /^(AA|A\+|A|AB|B|C|U)$/i.test(w));
  return { item, grade: g ? g.toUpperCase() : "", note: rest.filter((w) => w !== g).join(" ") };
}
function lineFromWeights(item, grade, weights) {
  const kg = weights.map((w) => round2(w > 100 ? w / 1e3 : w));
  return { item, grade, count: kg.length, totalKg: round2(kg.reduce((a, b) => a + b, 0), 2), weightsKg: kg };
}
function parseDeliveryText(text) {
  const m = String(text || "").trim().match(/^toko\s+(kiriman|terima)\b[:\s]*([\s\S]*)$/i);
  if (!m) return null;
  const out = { supplier: "", lines: [], unread: [] };
  const supplierWords = [];
  let cur = null;
  const close = () => {
    if (!cur) return;
    if (cur.weights.length && cur.count === void 0 && cur.total === void 0) out.lines.push(lineFromWeights(cur.item, cur.grade, cur.weights));
    else if (cur.count !== void 0 || cur.total !== void 0 || cur.weights.length) {
      const count = cur.count ?? cur.weights.length;
      const total = cur.total ?? cur.weights.reduce((a, b) => a + b, 0);
      out.lines.push({ item: cur.item, grade: cur.grade, count, totalKg: round2(total, 2) });
    } else out.unread.push(`${cur.item} (berat?)`);
    cur = null;
  };
  const tokens = m[2].replace(/,(?=\d)/g, ".").replace(/[;:=]+/g, " ").replace(/\n/g, " \n ").split(/[ \t,]+/).filter(Boolean);
  for (let k = 0; k < tokens.length; k++) {
    const w = tokens[k];
    if (w === "\n") continue;
    const item = itemOf(w);
    if (item && !(cur && !cur.weights.length && cur.count === void 0 && /^(A|B|C|U|AA)$/i.test(w))) {
      close();
      cur = { item, grade: "", weights: [] };
      continue;
    }
    if (!cur) {
      if (out.lines.length === 0) supplierWords.push(w);
      else out.unread.push(w);
      continue;
    }
    if (!cur.weights.length && cur.count === void 0 && /^(AA|A\+|A|AB|B|C|U)$/i.test(w)) {
      cur.grade = w.toUpperCase();
      continue;
    }
    if (/^\d+(\.\d+)?$/.test(w)) {
      const n = Number(w);
      const next = (tokens[k + 1] || "").toLowerCase();
      if (/^(butir|bh|buah|pcs)$/.test(next)) {
        cur.count = n;
        k++;
      } else if (/^kg$/.test(next)) {
        cur.total = n;
        k++;
      } else cur.weights.push(n > 100 ? n / 1e3 : n);
      continue;
    }
    if (/^(kg|butir|bh|buah|pcs)$/i.test(w)) continue;
    out.unread.push(w);
  }
  close();
  out.supplier = supplierWords.join(" ").trim();
  return out;
}
function deliveryTotals(d, failedKeys) {
  let count = 0;
  let kg = 0;
  let rejected = 0;
  let rejectedKg = 0;
  d.lines.forEach((l) => {
    count += l.count;
    kg += l.totalKg;
    l.fruitKeys?.forEach((k, i) => {
      if (failedKeys?.has(k)) {
        rejected++;
        rejectedKg += l.weightsKg?.[i] || 0;
      }
    });
  });
  for (const r of d.rejects || []) {
    rejected += r.count || 1;
    rejectedKg += r.weightKg || 0;
  }
  return { count, kg: round2(kg, 2), rejected, rejectedKg: round2(rejectedKg, 2) };
}
function supplierSummary(deliveries, failedKeys) {
  const m = /* @__PURE__ */ new Map();
  for (const d of deliveries) {
    const name = d.from === "kebun" ? FARM_NAME : supplierName(d.supplier);
    const r = m.get(name) || { supplier: name, deliveries: 0, count: 0, kg: 0, rejected: 0, rejectedKg: 0, pending: 0, last: "" };
    const t = deliveryTotals(d, failedKeys);
    r.deliveries++;
    r.count += t.count;
    r.kg = round2(r.kg + t.kg, 2);
    r.rejected += t.rejected;
    r.rejectedKg = round2(r.rejectedKg + t.rejectedKg, 2);
    if (d.from === "pemasok" && t.rejected && d.claim !== "claimed" && d.claim !== "none") r.pending++;
    if (d.date > r.last) r.last = d.date;
    m.set(name, r);
  }
  return [...m.values()].map((r) => ({ ...r, rate: r.count ? r.rejected / r.count : void 0 })).sort((a, b) => b.last.localeCompare(a.last) || a.supplier.localeCompare(b.supplier));
}
function supplierName(s) {
  const n = String(s || "").split(",")[0].trim().replace(/\s+/g, " ");
  return n ? n.replace(/\b\w/g, (c) => c.toUpperCase()) : "?";
}
var DELIVERY_ITEMS = STORE_ITEMS.fresh;
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ACTIONS,
  ACTION_INFO,
  CASE_EVENTS,
  CASE_EVENT_INFO,
  CASE_STATUSES,
  CASE_STATUS_INFO,
  CASE_UPDATES,
  DEFAULT_LABEL_RULES,
  DELIVERY_ITEMS,
  ENGINE_STAGE_WORDS,
  FAIL_REASONS,
  FARM_NAME,
  FARM_STAGES,
  FARM_STAGE_INFO,
  FIXED_PCT,
  FLIP_PCT,
  FRUIT_STAGES,
  HEALTH,
  HEALTH_INFO,
  HISTORY_DAYS,
  IMPROVING,
  ISSUES,
  ISSUE_INFO,
  ITEM_ALIASES,
  MAX_BAD,
  MIN_OUTCOMES,
  MOVE_PCT,
  PHOTO_CACHE_CONTROL,
  PHOTO_SIZES,
  REASON_RIPENESS,
  RECHECK_DAYS,
  SEASON_GAP_DAYS,
  SEASON_TASK_OF,
  STOCK_UNITS,
  STORE_CATS,
  STORE_FLOWS,
  STORE_ITEMS,
  STORE_KINDS,
  STORE_LOCS,
  STORE_TARGET,
  TREATMENT_PRODUCTS,
  TREATMENT_WORDS,
  TREATS,
  TRIAGE_RULES_VERSION,
  WEEK,
  byTime,
  checkLabelRules,
  compareTreeIds,
  dayTotal,
  deliveryTotals,
  doseSuggestion,
  farmItem,
  fruitOutcomes,
  fruitRemaining,
  healthOf,
  isAction,
  isFarmStage,
  isIssue,
  itemOf,
  labelBatang,
  labelEst,
  labelFruitset,
  labelTajuk,
  lastFruitCount,
  lineFromWeights,
  mergeLabelRules,
  newItemId,
  normalize,
  normalizeUnit,
  outsideWindow,
  packFromName,
  parseDeliveryText,
  parseSku,
  parseStoreText,
  priceFlags,
  regularPerKg,
  seasonDay,
  seasonStart,
  shelfDays,
  stageMismatch,
  stockBalances,
  stockLevel,
  stockQty,
  storeBalances,
  storeBoard,
  storeKey,
  supplierName,
  supplierSummary,
  toItemUnit,
  treatmentsInText,
  treeKpi,
  triageText,
  vendorKey,
  windowStats,
  wordHits,
  workerReply,
  worstHealth
});
