// 計算モジュールの入出力型。画面・サーバー・PDFで共通に使う。

export type MachineCode = 'GI130' | 'GI80' | 'GI50';
export type BackhoeCode = 'ミニ' | '0.25' | '0.45' | '0.7';
export type Test1Code = 'HEAD_CORE' | 'HEAD_MOLD';
export type Test2Code = 'DEEP_MOLD' | 'FULL_CORE';
export type EstimateStatus = '下書き' | '提出済' | '受注' | '失注';

/** 見積の形式（＝METHOD_0 の選択肢）。standard：GT⇔ES見積形式、manual：手入力用 */
export type EstimateFormat = 'standard' | 'manual';

/** 4-1 基本情報 */
export interface BasicInfo {
  status: EstimateStatus;
  costAddressee: string;
  customerName: string;
  submitDate: string; // YYYY-MM-DD
  projectName: string;
  projectSite: string;
  paymentTerms: string;
  validity: string;
  /** 鑑に印字する工法表記（2行目）。未設定の古いデータはマスタ METHOD_2 を使う */
  methodName?: string;
  /** 手入力用の METHOD_1（methodName はその下の METHOD_2）。GT⇔ES見積形式では使わない */
  method1Name?: string;
  /** 現場担当・営業担当（担当者印マスタの担当者名。未選択は空） */
  costPerson?: string;
  submitPerson?: string;
}

/** 4-2 数量算定明細（1行＝同一仕様の杭グループ） */
export interface QuantityRowInput {
  location: string;
  diameterMm: number | null;
  piles: number | null;
  drillLenM: number | null;
  improveLenM: number | null;
  additiveKgM3: number | null;
  note: string;
}

/** 4-3・4-4 条件と数量 */
export interface EstimateParams {
  soilRatio: number;
  lossRatio: number;
  wcRatio: number;
  improveDays: number;
  setupDays: number;
  testPileDays: number;
  removalDays: number;
  machineCode: MachineCode;
  bhCode: BackhoeCode;
  test1Code: Test1Code;
  test2Code: Test2Code;
  cementType: string;
  siloCount: number;
  transportCount: number;
  setupCount: number;
  bhCount: number;
  sampleCount: number;
  sampleNote: string;
  test1Count: number;
  test2Count: number;
  ucsCount: number;
  resistCount: number;
  overheadRate: number;
  gtNet: number;
  gtRate: number;
  endoRate: number;
  agreedRate: number;
  cementSubmitPrice: number;
}

/** 原価計算（報国⇔GT 原価）の1列＝1回の取決め。金額は円 */
export interface CostSheetColumn {
  agreedDate: string; // 確認日付 YYYY-MM-DD（空可）
  note?: string; // 記事（古いデータには無い）
  hokokuNet: number | null; // 外注先NET
  hokokuDailyRate: number | null; // GI/日 単価（外注先側）
  hokokuDays: number | null; // 施工日数（外注先側）
  cementTon: number | null; // 固化材ｔ数
  cementPrice: number | null; // 固化材単価（円/t）
  hokokuAdjust: number | null; // 外注先調整
  gtDailyRate: number | null; // GI/日 単価（GT側）
  gtDays: number | null; // 施工日数（GT側）
  gtAdjust: number | null; // GT調整
}

/**
 * 手入力用の内訳の行の種別
 * heading：見出し・文字だけの行（空行も可）、item：明細、
 * subtotal：小計（直前の小計より後の明細の合計）、running：累計（先頭からの明細の合計）
 */
export type ManualLineKind = 'heading' | 'item' | 'subtotal' | 'running';

export interface ManualLineInput {
  kind: ManualLineKind;
  name: string;
  spec: string;
  unit: string;
  qty: number | null;
  unitPrice: number | null;
  /** 単価が空のときだけ使う、直接入力の金額 */
  amount: number | null;
  remark: string;
}

/** 手入力用の見積（一般見積書ひな形.xlsx 相当） */
export interface ManualInput {
  lines: ManualLineInput[];
  discount: number; // 値引き（マイナスの数。無ければ 0）
}

/** 見積1件の入力値一式 */
export interface EstimateInput {
  /** 見積の形式。無い古いデータは standard */
  format?: EstimateFormat;
  /** 手入力用の内訳（format が manual のときだけ） */
  manual?: ManualInput;
  basic: BasicInfo;
  rows: QuantityRowInput[];
  params: EstimateParams;
  conditions: string[];
  /** 原価計算タブ（社内用。古いデータには無い） */
  costSheet?: CostSheetColumn[];
}

// ---- マスタ（5章） ----
export interface UnitPrice {
  diameterMm: number;
  improvePrice: number;
  emptyPrice: number;
  headPrice: number;
}
export interface Machine {
  code: MachineCode;
  transportFee: number;
  assemblyFee: number;
  dailyRate: number;
}
export interface Backhoe {
  code: BackhoeCode;
  transportFee: number;
  dailyRate: number;
}
export interface TestPrice {
  code: string;
  name: string;
  price: number;
  unit: string;
}
export interface Company {
  code: string; // GT / GT_YAMAGATA / ENDO / METHOD_0 / METHOD_1 / METHOD_2
  name: string;
  address: string;
  tel: string;
  fax: string;
}
/** 手入力用で選ぶ METHOD_1 と、その下の METHOD_2（工法表記マスタ） */
export interface ManualMethod {
  name: string;
  methods: string[];
}
/** 見積条件文・内訳明細書の区分になる工法。手入力用だけ method1Name を持つ */
export type MethodPair = Pick<BasicInfo, 'method1Name' | 'methodName'>;
/** 保存時点の単価スナップショット */
export interface MasterSnapshot {
  unitPrices: UnitPrice[];
  machines: Machine[];
  backhoes: Backhoe[];
  testPrices: TestPrice[];
  companies: Company[];
  /** 見積条件文の初期文（工法別の条件文を持たない古い見積だけ。新しい見積は空） */
  conditionTemplates: string[];
  /** 工法 → 見積条件文の初期文。キーは GT⇔ES見積形式は METHOD_2、手入力用は manualSetKey（METHOD_1 と METHOD_2 の組） */
  conditionSets?: Record<string, string[]>;
  /** manualSetKey → 内訳明細書の初期表示（手入力用だけ。未登録の工法は空） */
  manualLineSets?: Record<string, ManualLineInput[]>;
  /** GT⇔ES見積形式で選ぶ METHOD_2（GT⇔ES見積形式だけ） */
  standardMethods?: string[];
  /** 手入力用で選ぶ工法（手入力用だけ） */
  manualMethods?: ManualMethod[];
}

// ---- 計算結果 ----
export interface QuantityRowResult {
  rowNo: number;
  active: boolean;
  drillTotal: number;
  improveTotal: number;
  emptyLen1: number;
  emptyTotal: number;
  soilVolume: number;
  cementPerPileKg: number;
  cementTotalKg: number;
}

export interface QuantityResult {
  rows: QuantityRowResult[];
  soilVolumeTotal: number; // J17
  cementKgTotal: number; // M17
  residualSoil: number; // J19
  cementTon: number; // M19
  waterTotal: number; // M22
  waterPerDay: number | null; // M23
  workDays: number; // M29
  byDiameter: { diameterMm: number; piles: number; drillTotal: number; improveTotal: number }[];
}

export interface EstimateLine {
  key: string;
  name: string;
  spec: string;
  unit: string;
  qty: number;
  unitPrice: number;
  amount: number;
  remark: string;
}

export interface CostResult {
  workDays: number; // N23
  lines: EstimateLine[]; // 施工費〜端数調整
  subtotal: number; // 諸経費の計算基礎
  overhead: number;
  adjustment: number;
  total: number;
}

export interface SubmitResult {
  coefficient: number;
  listPrice: number; // 提出上代 N127
  lines: EstimateLine[]; // 明細行＋技術管理費＋諸経費
  detailTotal: number;
  remainder: number;
  techFee: number;
  overhead: number;
  total: number;
  cementRatio: number; // 固化材 提出単価 ÷ 原価単価
  cementDiff: number; // 係数どおりの場合との差額
}

export interface ProfitResult {
  endoNet: number;
  profit: number;
  profitRate: number;
  agreedAmount: number;
  finalProfit: number;
  finalProfitRate: number;
}

export interface ManualLineResult {
  kind: ManualLineKind;
  amount: number | null; // 金額が決まらない行は null（帳票では空欄）
}

/** 手入力用の計算結果 */
export interface ManualResult {
  lines: ManualLineResult[];
  detailTotal: number; // 内訳合計
  discount: number;
  total: number; // 御見積金額＝内訳合計＋値引き（マイナス）
}

export interface CalcResult {
  /** 手入力用のときだけ。他の項目は 0（submit.total・listPrice には御見積金額が入る） */
  manual?: ManualResult;
  quantity: QuantityResult;
  cost: CostResult;
  submit: SubmitResult;
  profit: ProfitResult;
  warnings: string[];
}
