// 繁體中文. Mostly the 简体中文 dictionary in traditional characters, with the wording its own
// users expect. The key tree is the one in `zh.ts`.
import type { Dict } from "./shape";

export const zh_tw: Dict = {
  common: {
    retry: "重試",
    ignore: "忽略",
    close: "關閉",
    unknown: "未知",
    loading: "載入中…",
    listing: "設定",
    back: "返回",
    gotIt: "知道了",
  },

  tab: {
    all: "全部",
    unlocked: "未鎖定",
    locked: "已鎖定",
    available: "待領養",
    adopted: "已領養",
    wish: "收藏",
  },

  sort: {
    priceAsc: "價格從低到高",
    priceDesc: "價格從高到低",
    timeAsc: "時間從舊到新",
    timeDesc: "時間從新到舊",
    relevance: "相關性",
    similarity: "依相似度从高到低",
    price: "價格",
    time: "時間",
    title: (mode: string) => `排序：${mode}`,
  },

  filter: {
    tabGroup: "設定分類",
    title: "篩選",
    more: "更多",
    colors: "顏色",
    races: "物種",
    priceMode: "價格顯示",
    enhance: "設定搜尋增強",
    reset: "重設",
    restorePrompts: "恢復所有提示",
    language: "介面語言",
    rebellion: "叛變模式",
    rebellionNote: "開啟後只顯示星火工坊的設定。",
    enhanceNote:
      "語義與影像搜尋由 Embedding 模型驅動，會把搜尋的文字與圖片傳到伺服器，伺服器零資料保留。",
    socialOnly: "只顯示有主人帳號的",
    socialNote: (n: number) => `查得到主人帳號的只有 ${n} 隻。`,
    socialMissing: "主人帳號的資料沒有載入成功，這個篩選暫時用不了。",
    debutOnly: "只顯示有出場照的",
    debutNote: (n: number) => `查得到出場照的只有 ${n} 隻。`,
    starfireDebutNote: (n: number) => `星火工坊裡有 ${n} 隻設定帶出場照。`,
    debutMissing: "出場照的資料沒有載入成功，這個篩選暫時用不了。",
    onlyUnlocked: "只顯示還沒被鎖定的設定",
    priceRange: "價格區間",
    priceMin: "最低價",
    priceMax: "最高價",
    /** How many rows the band holds, under the slider. */
    bandCount: (n: number) => `${n} 隻`,
  },

  price: {
    once: "一口價",
    installment: "12 期分期",
    hidden: "隱藏",
    noPrice: "無價",
  },

  detail: {
    fields: "商品資訊",
    positionOf: (n: number, total: number) => `第 ${n} 個，共 ${total} 個`,
    owner: "主人",
    painter: "畫師",
    painterNumbered: (n: number) => `畫師${n}`,
    race: "種族",
    color: "顏色",
    status: "狀態",
    deposit: "定金",
    created: "上架時間",
    updated: "更新時間",
    adoptionOpens: "開放時間",
    note: "備註",
    description: "詳細描述",
    translate: "機器翻譯這段介紹",
    showOriginal: "看原文",
    translatedNote: "機器翻譯",
    lockedNow: "鎖定中",
    locked: "已鎖定",
    unlocked: "未鎖定",
    adopted: "已領養",
    notFound: "找不到該設定",
    goOfficial: "前往官網",
    wantAdopt: "我要領養",
    playDebut: "播放出場影片",
    selectDebut: "選擇出場影片",
    openPicture: "打開這張圖",
  },

  card: {
    wish: "收藏",
    wished: "已收藏",
    locked: "已鎖定",
    downPayment: "首付",
    monthly: "月付",
  },

  chrome: {
    home: "首頁",
    toTop: "回到頂端",
    stats: "數據統計",
  },

  search: {
    placeholder: "搜尋名稱／描述／ID",
    placeholderEnhanced: "愛吃肉的棒小龍",
    examples:
      "愛吃肉的棒小龍 | 雪地裡的白狐狸 | 會發光的守夜龍 | 披著狼皮的羊 | 萬聖節的搗蛋鬼 | 藻海裡的實驗體 | 提夜燈的守夜犬",
    clear: "清除搜尋",
    open: "搜尋",
    close: "關閉搜尋",
  },

  picture: {
    find: "找類似的",
    failed: "沒搜成",
    unreadable: "這張圖片讀不出來",
    heic: "這個瀏覽器解不了 HEIC 照片",
    tooBig: "這張圖片太大了",
    missing: "圖片載入失敗",
    xBlocked: "當前網路無法連接到 X（Twitter）",
    xBlockedNote: "這不是你的錯，也不是我們的問題",
    xRefused: "你的瀏覽器攔截了 X（Twitter）上的圖片",
    xRefusedNote: "Firefox 等瀏覽器把它放進了防追蹤過濾名單",
    xRefusedFix:
      "在網址列左邊的按鈕裡關閉增強型追蹤保護，或點擊這裡直接開啟圖片",
    noAnswer: "服務沒有回應",
    offline: "沒連上服務",
    timeout: "等太久了",
    change: "換一張",
    uploading: "上傳中",
    searching: "尋找中",
    queued: "正在排隊",
    waiting: "還在排隊，前面有點多",
    dropHint: "可以拖入圖片、貼上圖片，或點擊選擇",
    later: "稍後再試",
    matchTitle: "影像比對結果",
    question: "是哪一隻毛毛？上傳就知道",
    hint: "展會隨拍、設計稿都行",
  },

  zoom: {
    close: "關閉大圖",
    in: "放大",
    out: "縮小",
  },

  related: {
    title: "類似設定",
    loading: "類似設定載入中",
    onlyUnlockedShort: "只看未鎖定",
    noneUnlocked: "沒有未鎖定的類似設定",
    open: (label: string, name: string) => `看 ${label} ${name}`,
  },

  notify: {
    locked: "已鎖定",
    unlocked: "已取消鎖定",
    adopted: "已領養",
    available: "待領養",
    priceUp: "↑ 漲價",
    priceDown: "↓ 降價",
    dismiss: "忽略",
    expand: (n: number) => `展開 ${n} 條通知`,
    title: "變更通知",
    collapse: "收起",
  },

  stats: {
    lockState: "鎖定狀態",
    adoptionState: "領養狀態",
    onceDistribution: "一次性支付價格分布",
    colorDistribution: "顏色分布",
    raceDistribution: "物種分布",
    monthAvg: "每月新增設定均價",
    monthCount: "每月新增設定個數",
    axisCount: "數量",
    axisAvg: "均價",
    count: (n: number) => `${n} 個`,
    times: (n: number) => `${n} 次`,
    totalTimes: (n: number) => `共 ${n} 次出現`,
    totalListings: (n: number) => `共 ${n} 個設定`,
    months: (n: number) => `共 ${n} 個月`,
    avgMedian: (avg: string, median: string) => `均值 ${avg} | 中位 ${median}`,
    band: (low: string, high: string, count: number) =>
      `${low}-${high}: ${count} 個`,
    /** The axis fits a short label, so the year keeps two digits: 24年3月 is how Furmony writes it. */
    monthLabel: (year: number, month: number) => `${year % 100}年${month}月`,
    noData: "無資料",
  },

  empty: {
    fetchFailedTitle: "沒有載入設定",
    fetchFailedAction: "試過幾次，還是沒拿到",
    noSocialTitle: "沒有查到主人帳號的設定",
    noDebutTitle: "沒有查到出場照的設定",
    noWishTitle: "還沒有收藏",
    pictureFailedTitle: "沒找到結果",
    pictureFailedAction: "換一張圖，或稍後重試",
    pictureNoneTitle: "沒有很像的",
    pictureNoneAction: "換一張圖試試",
    enhanceFailedTitle: "增強搜尋失敗",
    enhanceFailedLine: "文字比對也沒有結果",
    filtersTitle: "目前篩選下沒有設定",
    queryTitle: (query: string) => `沒有「${query}」相關設定`,
    queryLine: "換個詞試試",
    nothingTitle: "沒有可顯示的設定",
    nothingAction: "稍後再試，或去官網看看",
    clearSearch: "清除搜尋",
    clearFilters: "清除篩選",
    closeFilter: "關閉該篩選",
  },

  info: {
    /** The money paid first, which is the number a user decides on. */
    downPayment: "首付",
    monthly: "月付",
    periods: (n: number) => `×${n}期`,
    total: (price: string) => `共 ${price}`,
    original: "原價",
    /** 8.5 折 means the price is 85 % of the original. */
    discount: (tenths: number) => `${tenths.toFixed(1)}折`,
  },

  band: {
    copyright:
      "所有圖片與文字素材均源自 Furmony（furmony.com），著作權屬於原作者；本頁面僅供瀏覽展示。",
    copyrightStarfire:
      "所有圖片與文字素材均源自星火工坊（fur-starfire.com），著作權屬於原作者；本頁面僅供瀏覽展示。",
    codeBefore: "程式碼以",
    license: "MIT 協議",
    codeAfter: "開源",
    repository: "專案倉庫",
  },

  money: {
    /** 繁體中文 puts the word after the number. */
    amount: (n: number) => `${n}元`,
  },

  brand: {
    douyin: "抖音",
    xiaohongshu: "小紅書",
  },

  push: {
    title: "通知",
    note: "當有新設定上架，或鎖定狀態變化，瀏覽器會發送通知。",
    meaning: "開關表示伺服器上的記錄。能否收到，還要看這台裝置的通知設定。",
    news: "新設定",
    lock: "鎖定狀態",
    checking: "正在取得通知狀態…",
    opening: "正在開啟通知…",
    setting: "正在設置通知…",
    closing: "正在關閉通知…",
    pending: "通知已啟用，但與推送伺服器連線暫時出現異常，稍後將重試。",
    denied: "通知權限被拒絕，請在瀏覽器設定裡打開。",
    rejected: "這台設備的通知服務暫時無法註冊，請重新嘗試。",
    busy: "操作過於頻繁，請稍後再嘗試。",
    unreachable: "暫時無法連線通知服務，請稍後再試。",
    broken: "通知服務模組載入失敗，請重新開啟頁面。",
    installIosLine: "新增至主畫面後，這裡才收得到通知。",
    installMacLine: "把這個網站轉換成 App 後，這裡才收得到通知。",
    unsupported: "這個瀏覽器不支援網頁通知。",
    /** Apple's instructions sit at one address that covers every system version. */
    installHelp: "查看 Apple 的官方說明",
  },

  storage: {
    /** The notice after the first save, on a browser that deletes stored data without a visit. */
    title: "Safari 會忘記你收藏的設定",
    fact: "在你連續 7 天沒有開啟這個網站後，Safari 會移除本網站的資料。",
    installIosLine:
      "新增到主螢幕，Safari 就不會再清理這些資料，你還可以接收新設定上架和鎖定狀態變化的通知。",
    installMacLine:
      "將這個網站轉換成 App，Safari 就不會再清理這些資料，你還可以接收新設定上架和鎖定狀態變化的通知。",
    keepLine: "在 Safari 中開啟這個頁面才可以新增。",
    /** The other way out, the one that asks nothing of the browser. */
    visitLine: "或者，記得常來喔～",
    appleGuide: "查看 Apple 的官方說明。",
  },

  error: {
    /** The dialog a failed load opens: a title, then what to do about it. */
    loadTitle: "列表獲取失敗",
    loadLine: "螢幕上的內容可能不太全，再試試看",
  },

  commission: {
    fullSuitOnly: "僅支援全裝委託",
    fullHalfHead: "支援全裝／半裝／單頭委託",
    halfSuitOnly: "僅支援半裝委託",
    headOnly: "僅支援單頭委託",
    fullOrHead: "支援全裝／單頭委託",
  },
};
