// Data model

export interface ColorVo {
  colorId?: number;
  harmonyColor?: { colorName?: string };
}

export interface PainterVo {
  painterid: number;
  painterName?: string;
  avatarPhoto?: string;
  desc?: string;
  level?: number;
}

export interface RaceVo {
  raceId?: number;
  raceName?: string;
}

export interface DetailVo {
  detailPicture?: string;
}

export type ListingSource = "furmony" | "starfire";

export interface AdoptListing {
  adoptId: number;
  /** Starfire's character code (FID.000117), shown where the gallery prints its id. */
  fid?: string;
  adoptName?: string;
  paintersId: number;
  productId: number;
  adoptPicture?: string;
  adoptHeadPicture?: string;
  raceId?: number;
  allcost?: number;
  earnest?: number;
  nonrecurringExpense?: number;
  status?: number; // 1 = adopted
  isShow?: number;
  isLock?: number; // 1 = on hold, 2 = paid lock, 0 or missing = free
  detailDescription?: string;
  createBy?: string;
  createTime?: string; // "yyyy-MM-dd HH:mm:ss"
  updateBy?: string;
  updateTime?: string;
  /** When Starfire's listing opens for adoption (not the moment it was adopted). */
  openTime?: string;
  /** Starfire's commission type dict value, shown as a status tag. */
  commissionType?: string;
  remark?: string;
  harmonyAdoptDetails?: DetailVo[];
  harmonyAdoptColorVos?: ColorVo[];
  harmonyPainterVo?: PainterVo;
  harmonyRace?: RaceVo;
  source?: ListingSource;
}

export interface AdoptListResponse {
  total: number;
  rows: AdoptListing[];
  code: number;
  msg: string;
}
