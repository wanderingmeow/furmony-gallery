// 한국어. The key tree is the one in `zh.ts`.
import type { Dict } from "./shape";

export const ko: Dict = {
  common: {
    retry: "다시 시도",
    ignore: "무시",
    close: "닫기",
    unknown: "알 수 없음",
    loading: "불러오는 중…",
    listing: "캐릭터",
    back: "뒤로",
    gotIt: "알겠어요",
  },

  tab: {
    all: "전체",
    unlocked: "미잠금",
    locked: "잠금",
    available: "분양 중",
    adopted: "분양 완료",
    wish: "찜",
  },

  sort: {
    priceAsc: "가격 낮은 순",
    priceDesc: "가격 높은 순",
    timeAsc: "오래된 순",
    timeDesc: "최신 순",
    relevance: "관련도",
    similarity: "유사도 높은 순",
    price: "가격",
    time: "시간",
    title: (mode: string) => `정렬: ${mode}`,
  },

  filter: {
    tabGroup: "캐릭터 분류",
    title: "필터",
    more: "더보기",
    colors: "색상",
    races: "종족",
    priceMode: "가격 표시",
    enhance: "캐릭터 검색 강화",
    reset: "초기화",
    restorePrompts: "모든 알림 복원",
    language: "인터페이스 언어",
    rebellion: "리벨리온 모드",
    rebellionNote: "켜면 스타파이어 공방의 캐릭터만 표시합니다.",
    enhanceNote:
      "의미와 이미지 검색은 임베딩 모델로 동작합니다. 검색에 쓰는 문장과 이미지는 서버로 전송되며, 서버는 데이터를 전혀 보관하지 않습니다.",
    socialOnly: "오너 계정이 있는 캐릭터만",
    socialNote: (n: number) =>
      `오너 계정을 찾을 수 있는 캐릭터는 ${n}개뿐이며, 수동으로 추가 중입니다…`,
    debutOnly: "데뷔 사진이 있는 캐릭터만",
    debutNote: (n: number) =>
      `데뷔 사진을 찾을 수 있는 캐릭터는 ${n}개뿐이며, 수동으로 추가 중입니다…`,
    starfireDebutNote: (n: number) =>
      `스타파이어 공방에는 데뷔 사진이 있는 캐릭터가 ${n}개 있습니다.`,
    debutMissing:
      "데뷔 사진 데이터를 불러오지 못해 이 필터를 사용할 수 없습니다.",
    socialMissing:
      "오너 계정 정보를 불러오지 못해 이 필터를 사용할 수 없습니다.",
    onlyUnlocked: "잠금되지 않은 캐릭터만 표시",
    priceRange: "가격 범위",
    priceMin: "최저가",
    priceMax: "최고가",
    bandCount: (n: number) => `${n}개`,
  },

  price: {
    once: "일시불",
    installment: "12개월 할부",
    hidden: "숨기기",
    noPrice: "가격 없음",
  },

  detail: {
    fields: "상품 정보",
    positionOf: (n: number, total: number) => `전체 ${total}개 중 ${n}번째`,
    owner: "오너",
    painter: "작가",
    painterNumbered: (n: number) => `작가${n}`,
    race: "종족",
    color: "색상",
    status: "상태",
    deposit: "계약금",
    created: "등록일",
    updated: "수정일",
    adoptionOpens: "분양 시작일",
    note: "비고",
    description: "상세 설명",
    translate: "이 설명을 기계 번역",
    showOriginal: "원문 보기",
    translatedNote: "기계 번역",
    lockedNow: "잠금 중",
    locked: "잠금",
    unlocked: "미잠금",
    adopted: "분양 완료",
    notFound: "캐릭터를 찾을 수 없습니다",
    goOfficial: "공식 사이트로 이동",
    playDebut: "데뷔 영상 재생",
    selectDebut: "데뷔 영상 선택",
    openPicture: "이 이미지 열기",
  },

  card: {
    wish: "찜",
    wished: "찜 완료",
    locked: "잠금",
    downPayment: "선금",
    monthly: "월 납입금",
  },

  chrome: {
    toTop: "맨 위로",
    stats: "통계",
  },

  search: {
    placeholder: "이름/설명/ID 검색",
    placeholderEnhanced: "고기 좋아하는 작은 용",
    examples:
      "고기 좋아하는 작은 용 | 눈밭의 하얀 여우 | 빛나는 밤의 수호룡 | 늑대 가죽을 쓴 양 | 할로윈 장난꾸러기 | 실험실 탈출자 | 밤등을 든 수호견",
    clear: "검색 지우기",
    open: "검색",
    close: "검색 닫기",
  },

  picture: {
    find: "비슷한 이미지 찾기",
    failed: "검색 실패",
    unreadable: "이 이미지를 읽을 수 없습니다",
    heic: "이 브라우저에서는 HEIC 사진을 열 수 없습니다",
    tooBig: "이 이미지는 너무 큽니다",
    missing: "이미지 로드 실패",
    xBlocked: "현재 네트워크에서 X(Twitter)에 연결할 수 없습니다",
    xBlockedNote: "이것은 당신의 잘못도 우리의 문제도 아닙니다",
    xRefused: "브라우저가 X(Twitter) 이미지를 차단했습니다",
    xRefusedNote: "Firefox 등은 이를 추적 방지 필터 목록에 넣습니다",
    xRefusedFix:
      "주소창 왼쪽 버튼에서 강화 추적 방지를 끄거나, 여기를 눌러 이미지를 직접 엽니다",
    noAnswer: "서비스가 응답하지 않습니다",
    offline: "서비스에 연결할 수 없습니다",
    timeout: "너무 오래 기다렸습니다",
    change: "다른 이미지",
    uploading: "업로드 중",
    searching: "검색 중",
    queued: "대기 중",
    waiting: "아직 대기 중입니다. 앞에 사람이 많습니다",
    dropHint: "이미지를 드래그하거나 붙여넣거나 클릭하여 선택할 수 있습니다",
    later: "나중에 다시 시도",
    matchTitle: "시각적 매칭 결과",
    question: "어떤 아이인가요? 업로드하면 알 수 있습니다",
    hint: "전시회 사진이나 디자인 초안도 좋습니다",
  },

  zoom: {
    close: "큰 이미지 닫기",
    in: "확대",
    out: "축소",
  },

  related: {
    title: "비슷한 캐릭터",
    loading: "비슷한 캐릭터 불러오는 중",
    onlyUnlockedShort: "미잠금만 보기",
    noneUnlocked: "미잠금 비슷한 캐릭터가 없습니다",
    open: (label: string, name: string) => `${label} ${name} 보기`,
  },

  notify: {
    locked: "잠금",
    unlocked: "잠금 해제",
    adopted: "분양 완료",
    available: "분양 중",
    priceUp: "↑ 가격 상승",
    priceDown: "↓ 가격 하락",
    dismiss: "무시",
    expand: (n: number) => `알림 ${n}개 펼치기`,
    title: "변경 알림",
    collapse: "접기",
  },

  stats: {
    lockState: "잠금 상태",
    adoptionState: "분양 상태",
    onceDistribution: "일시불 가격 분포",
    colorDistribution: "색상 분포",
    raceDistribution: "종족 분포",
    monthAvg: "월별 신규 캐릭터 평균 가격",
    monthCount: "월별 신규 캐릭터 수",
    axisCount: "수량",
    axisAvg: "평균 가격",
    count: (n: number) => `${n}개`,
    times: (n: number) => `${n}회`,
    totalTimes: (n: number) => `총 ${n}회 등장`,
    totalListings: (n: number) => `총 ${n}개 캐릭터`,
    months: (n: number) => `총 ${n}개월`,
    avgMedian: (avg: string, median: string) =>
      `평균 ${avg} | 중앙값 ${median}`,
    band: (low: string, high: string, count: number) =>
      `${low}-${high}: ${count}개`,
    monthLabel: (year: number, month: number) => `${year % 100}년 ${month}월`,
    noData: "데이터 없음",
  },

  empty: {
    fetchFailedTitle: "캐릭터를 불러오지 못했습니다",
    fetchFailedAction: "여러 번 시도했지만 가져오지 못했습니다",
    noSocialTitle: "오너 계정이 있는 캐릭터를 찾지 못했습니다",
    noDebutTitle: "데뷔 사진이 있는 캐릭터를 찾지 못했습니다",
    noWishTitle: "아직 찜한 캐릭터가 없습니다",
    pictureFailedTitle: "결과를 찾지 못했습니다",
    pictureFailedAction: "다른 이미지로 시도하거나 나중에 다시 시도하세요",
    pictureNoneTitle: "비슷한 것이 없습니다",
    pictureNoneAction: "다른 이미지로 시도해 보세요",
    enhanceFailedTitle: "강화 검색 실패",
    enhanceFailedLine: "텍스트 매칭도 결과가 없습니다",
    filtersTitle: "현재 필터에 캐릭터가 없습니다",
    queryTitle: (query: string) => `「${query}」 관련 캐릭터가 없습니다`,
    queryLine: "다른 단어로 시도해 보세요",
    nothingTitle: "표시할 캐릭터가 없습니다",
    nothingAction: "나중에 다시 시도하거나 공식 사이트를 확인하세요",
    clearSearch: "검색 지우기",
    clearFilters: "필터 지우기",
    closeFilter: "이 필터 닫기",
  },

  info: {
    downPayment: "선금",
    monthly: "월 납입금",
    periods: (n: number) => `×${n}개월`,
    total: (price: string) => `총 ${price}`,
    original: "원래 가격",
    discount: (tenths: number) => `${Math.round((10 - tenths) * 10)}% 할인`,
  },

  band: {
    copyright:
      "모든 이미지와 텍스트 자료는 Furmony(furmony.com)에서 비롯되었으며, 저작권은 원작자에게 있습니다. 이 페이지는 열람용으로만 사용되며 상업적으로 이용되지 않습니다.",
    copyrightStarfire:
      "모든 이미지와 텍스트 자료는 스타파이어 공방(fur-starfire.com)에서 비롯되었으며, 저작권은 원작자에게 있습니다. 이 페이지는 열람용으로만 사용되며 상업적으로 이용되지 않습니다.",
    codeBefore: "코드는",
    license: "MIT 라이선스",
    codeAfter: "로 오픈소스입니다",
    repository: "프로젝트 저장소",
  },

  money: {
    amount: (n: number) => `${n}위안`,
  },

  brand: {
    douyin: "더우인",
    xiaohongshu: "샤오홍슈",
  },

  push: {
    title: "알림",
    note: "새 캐릭터가 등록되거나 잠금 상태가 변경되면 브라우저가 알림을 보냅니다.",
    meaning:
      "스위치는 서버의 기록을 나타냅니다. 실제로 받을 수 있는지는 이 기기의 알림 설정에 따라 달라집니다.",
    news: "새 캐릭터",
    lock: "잠금 상태",
    checking: "알림 상태를 확인하는 중…",
    opening: "알림을 켜는 중…",
    setting: "알림을 설정하는 중…",
    closing: "알림을 끄는 중…",
    pending:
      "알림이 활성화되었지만 푸시 서버와의 연결에 일시적인 문제가 있어 곧 다시 시도합니다.",
    denied: "알림 권한이 거부되었습니다. 브라우저 설정에서 켜 주세요.",
    rejected: "이 기기의 알림 서비스를 등록할 수 없습니다. 다시 시도해 주세요.",
    busy: "작업이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
    unreachable:
      "알림 서비스에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.",
    broken:
      "알림 서비스 모듈을 불러오지 못했습니다. 페이지를 다시 열어 주세요.",
    installIosLine: "홈 화면에 추가해야 여기서 알림을 받을 수 있습니다.",
    installMacLine:
      "이 웹사이트를 앱으로 변환해야 여기서 알림을 받을 수 있습니다.",
    unsupported: "이 브라우저는 웹 알림을 지원하지 않습니다.",
    installHelp: "Apple 공식 안내 보기",
  },

  storage: {
    title: "Safari가 찜한 캐릭터와 설정을 잊어버립니다",
    fact: "이 웹사이트를 7일 연속으로 열지 않으면 Safari가 이 사이트의 데이터를 삭제합니다.",
    installIosLine:
      "홈 화면에 추가하면 Safari가 이 데이터를 삭제하지 않으며, 새 캐릭터 등록과 잠금 상태 변경 알림도 받을 수 있습니다.",
    installMacLine:
      "이 웹사이트를 앱으로 변환하면 Safari가 이 데이터를 삭제하지 않으며, 새 캐릭터 등록과 잠금 상태 변경 알림도 받을 수 있습니다.",
    keepLine: "Safari에서 이 페이지를 열어야 추가할 수 있습니다.",
    visitLine: "또는 자주 방문해 주세요~",
    appleGuide: "Apple 공식 안내 보기.",
  },

  error: {
    loadTitle: "목록을 불러오지 못했습니다",
    loadLine: "화면 내용이 완전하지 않을 수 있습니다. 다시 시도해 주세요",
  },

  commission: {
    fullSuitOnly: "풀슈트 커미션만 가능",
    fullHalfHead: "풀슈트/파셜/헤드 커미션 가능",
    halfSuitOnly: "파셜 커미션만 가능",
    headOnly: "헤드 커미션만 가능",
    fullOrHead: "풀슈트/헤드 커미션 가능",
  },
};
