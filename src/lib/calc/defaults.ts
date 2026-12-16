import { emptyCostColumn } from './costSheet';
import { conditionsOf, defaultCementSubmitPrice, manualLinesOf } from './master';
import { defaultManual } from './manual';
import type { EstimateFormat, EstimateInput, EstimateParams, ManualMethod, MasterSnapshot, MethodPair, QuantityRowInput } from './types';

/** 元Excelの値（要領書 5章）。DBのシードとテストで使う */
export const DEFAULT_MASTER: MasterSnapshot = {
  unitPrices: [
    { diameterMm: 1800, improvePrice: 8000, emptyPrice: 6000, headPrice: 3000 },
    { diameterMm: 1700, improvePrice: 7500, emptyPrice: 5625, headPrice: 3000 },
    { diameterMm: 1600, improvePrice: 7000, emptyPrice: 5250, headPrice: 3000 },
    { diameterMm: 1500, improvePrice: 6500, emptyPrice: 4875, headPrice: 2500 },
    { diameterMm: 1400, improvePrice: 6000, emptyPrice: 4500, headPrice: 2500 },
    { diameterMm: 1300, improvePrice: 5500, emptyPrice: 4125, headPrice: 2500 },
    { diameterMm: 1200, improvePrice: 5000, emptyPrice: 3750, headPrice: 1500 },
    { diameterMm: 1100, improvePrice: 4500, emptyPrice: 3375, headPrice: 1500 },
    { diameterMm: 1000, improvePrice: 4000, emptyPrice: 3000, headPrice: 1500 },
    { diameterMm: 900, improvePrice: 3500, emptyPrice: 2625, headPrice: 1250 },
    { diameterMm: 800, improvePrice: 3000, emptyPrice: 2250, headPrice: 1250 },
    { diameterMm: 700, improvePrice: 2500, emptyPrice: 1875, headPrice: 1250 },
    { diameterMm: 600, improvePrice: 2000, emptyPrice: 1000, headPrice: 1000 },
    { diameterMm: 500, improvePrice: 2000, emptyPrice: 1000, headPrice: 1000 },
  ],
  machines: [
    { code: 'GI130', transportFee: 300000, assemblyFee: 100000, dailyRate: 80000 },
    { code: 'GI80', transportFee: 200000, assemblyFee: 100000, dailyRate: 60000 },
    { code: 'GI50', transportFee: 80000, assemblyFee: 30000, dailyRate: 20000 },
  ],
  backhoes: [
    { code: 'ミニ', transportFee: 20000, dailyRate: 12000 },
    { code: '0.25', transportFee: 20000, dailyRate: 15000 },
    { code: '0.45', transportFee: 60000, dailyRate: 20000 },
    { code: '0.7', transportFee: 100000, dailyRate: 25000 },
  ],
  testPrices: [
    { code: 'SAMPLE', name: '土質サンプル採取費', price: 20000, unit: 'ヶ所' },
    { code: 'MIX', name: '配合試験', price: 40000, unit: 'ヶ所' },
    { code: 'CR6', name: '六価クロム溶出試験', price: 15000, unit: 'セット' },
    { code: 'HEAD_CORE', name: '頭部コア', price: 10000, unit: 'ヶ所' },
    { code: 'HEAD_MOLD', name: '頭部モールドコア', price: 10000, unit: 'ヶ所' },
    { code: 'DEEP_MOLD', name: '深部モールドコア', price: 20000, unit: 'ヶ所' },
    { code: 'FULL_CORE', name: '全長コア', price: 160000, unit: 'ヶ所' },
    { code: 'UCS', name: '一軸圧縮試験', price: 10000, unit: '検体' },
    { code: 'RESIST', name: '比抵抗測定', price: 10000, unit: 'ヶ所' },
    { code: 'TECH', name: '技術管理費', price: 70000, unit: '日' },
    { code: 'CEMENT', name: '六価クロム対応型固化材', price: 19000, unit: 't' },
    { code: 'CEMENT_ORG', name: '有機質土用固化材', price: 19000, unit: 't' },
    { code: 'SILO', name: 'セメントサイロ（30t）', price: 500000, unit: '台' },
    { code: 'SUBMIT_TECH_RATIO', name: '提出見積 残額の技術管理費配分率', price: 0.6, unit: '率' },
  ],
  companies: [
    { code: 'GT', name: '有限会社グランドテック', address: '福島県伊達市保原町富沢字磐城前9-1', tel: '024-576-4182', fax: '024-576-4187' },
    {
      code: 'GT_YAMAGATA',
      name: '山形営業所',
      address: '山形県山形市南三番町11-25南三番館Ⅱ（株）遠藤ソイル事務所内',
      tel: '023-687-1476',
      fax: '023-687-1479',
    },
    { code: 'ENDO', name: '株式会社遠藤ソイル', address: '山形県山形市南三番町11-25南三番館Ⅱ', tel: '023-687-1476', fax: '023-687-1479' },
    { code: 'METHOD_0', name: 'GT⇔ES見積形式', address: '', tel: '', fax: '' },
    { code: 'METHOD_1', name: 'スラリー系機械撹拌式深層混合処理工法', address: '', tel: '', fax: '' },
    { code: 'METHOD_2', name: 'ウルトラコラム工法(GBRC 性能証明 第08-06号)', address: '', tel: '', fax: '' },
  ],
  // 元Excel「見積条件」シートの①〜⑱の文面を、マスタ管理画面または seed で登録する
  conditionTemplates: [],
};

export const MAX_ROWS = 20;
/** 元Excel「数量算定表」の明細行数（4〜16行目） */
export const EXCEL_ROWS = 13;

export const DEFAULT_PARAMS: EstimateParams = {
  soilRatio: 0.2,
  lossRatio: 0.1,
  wcRatio: 0.6,
  improveDays: 0,
  setupDays: 0,
  testPileDays: 0,
  removalDays: 0,
  machineCode: 'GI50',
  bhCode: 'ミニ',
  test1Code: 'HEAD_CORE',
  test2Code: 'FULL_CORE',
  cementType: '六価クロム対応型固化材',
  siloCount: 0,
  transportCount: 1,
  setupCount: 1,
  bhCount: 1,
  sampleCount: 1,
  sampleNote: 'BH,オペ別途',
  test1Count: 3,
  test2Count: 1,
  ucsCount: 4,
  resistCount: 0,
  overheadRate: 0.05,
  gtNet: 0,
  gtRate: 0.65,
  endoRate: 0.82,
  agreedRate: -0.1,
  cementSubmitPrice: 23000,
};

/** 数量算定タブの集計条件。手入力用の見積では、params のうちこれだけを使う */
export const QUANTITY_PARAMS = ['soilRatio', 'lossRatio', 'wcRatio', 'improveDays', 'setupDays', 'testPileDays', 'removalDays'] as const;

export const emptyRow = (): QuantityRowInput => ({
  location: '',
  diameterMm: null,
  piles: null,
  drillLenM: null,
  improveLenM: null,
  additiveKgM3: null,
  note: '',
});

/** GT⇔ES見積形式で選べる工法（先頭が新規作成の既定）。一覧を持たない古い見積は、以前から選べた3工法 */
export const standardMethodsOf = (master: MasterSnapshot | null | undefined): readonly string[] =>
  master?.standardMethods?.length ? master.standardMethods : OPTIONS.methodName;

/** 手入力用で選べる工法。一覧を持たない古い見積は、以前から選べた3工法 */
export const manualMethodsOf = (master: MasterSnapshot | null | undefined): ManualMethod[] =>
  master?.manualMethods?.length ? master.manualMethods : DEFAULT_MANUAL_METHODS;

/** 新規作成の既定の形式：マスタ METHOD_0 が「手入力」なら手入力用 */
export const formatOfMethod0 = (method0: string | undefined): EstimateFormat => (method0 === METHOD0_NAMES.manual ? 'manual' : 'standard');

/** 手入力用の新規見積（内訳はマスタ「内訳明細書」の行。未登録なら空欄の明細15行） */
function defaultManualInput(master: MasterSnapshot, today: string): EstimateInput {
  const m1 = manualMethodsOf(master)[0]; // 既定は工法表記マスタの先頭
  const pair: MethodPair = { method1Name: m1.name, methodName: m1.methods[0] };
  return {
    format: 'manual',
    basic: {
      status: '下書き',
      costAddressee: '',
      customerName: '',
      submitDate: today,
      projectName: '',
      projectSite: '',
      paymentTerms: '従来通り',
      validity: '発行後30日',
      ...pair,
    },
    rows: [emptyRow()],
    params: { ...DEFAULT_PARAMS },
    conditions: [...conditionsOf(master, pair)],
    costSheet: [emptyCostColumn()],
    manual: defaultManual(manualLinesOf(master, pair)),
  };
}

export function defaultInput(master: MasterSnapshot, today: string, format: EstimateFormat = 'standard'): EstimateInput {
  if (format === 'manual') return defaultManualInput(master, today);
  const methodName = standardMethodsOf(master)[0];
  return {
    format,
    basic: {
      status: '下書き',
      costAddressee: '株式会社遠藤ソイル',
      customerName: '',
      submitDate: today,
      projectName: '',
      projectSite: '',
      paymentTerms: '従来通り',
      validity: '発行後60日',
      methodName,
    },
    rows: [emptyRow()],
    params: { ...DEFAULT_PARAMS, cementSubmitPrice: defaultCementSubmitPrice(master, DEFAULT_PARAMS.cementType) },
    conditions: [...conditionsOf(master, { methodName })],
    costSheet: [emptyCostColumn()],
  };
}

/** METHOD_0（見積の形式の判定）の選択肢。マスタ画面の「選択1」にも出す */
export const METHOD0_NAMES: Record<EstimateFormat, string> = { standard: 'GT⇔ES見積形式', manual: '手入力' };
/** GT⇔ES見積形式の METHOD_1（鑑の工法表記1行目）。固定 */
export const STANDARD_METHOD1 = 'スラリー系機械撹拌式深層混合処理工法';
/** 画面に出す見積の形式の名称 */
export const FORMAT_NAMES: Record<EstimateFormat, string> = { standard: 'GT⇔ES見積形式', manual: '手入力用' };
/** 担当者の役割。cost＝costPerson、submit＝submitPerson */
export type PersonRole = 'cost' | 'submit';
const PERSON_CAPTIONS: Record<EstimateFormat, Record<PersonRole, string>> = {
  standard: { cost: '現場担当', submit: '営業担当' },
  manual: { cost: '積算担当', submit: '見積担当' },
};
/** 担当者の名称（画面と表紙の印欄で共用） */
export const personCaption = (format: EstimateFormat | undefined, role: PersonRole) => PERSON_CAPTIONS[format ?? 'standard'][role];

export const FORMATS = ['standard', 'manual'] as const;
export const isFormat = (v: unknown): v is EstimateFormat => v === 'standard' || v === 'manual';

export const OPTIONS = {
  method0: [METHOD0_NAMES.standard, METHOD0_NAMES.manual] as const,
  machine: ['GI130', 'GI80', 'GI50'] as const,
  backhoe: ['ミニ', '0.25', '0.45', '0.7'] as const,
  test1: ['HEAD_CORE', 'HEAD_MOLD'] as const,
  test2: ['DEEP_MOLD', 'FULL_CORE'] as const,
  cementType: ['六価クロム対応型固化材', '有機質土用固化材'] as const,
  sampleNote: ['BH,オペ別途', ''] as const,
  status: ['下書き', '提出済', '受注', '失注'] as const,
  /** GT⇔ES見積形式の METHOD_2（鑑の工法表記2行目）の初期値。今の選択肢は工法表記マスタにある */
  methodName: [
    'ウルトラコラム工法(GBRC 性能証明 第08-06号)',
    'GIコラム-S工法(GBRC 性能証明 第18-01号 改1)',
    '一般柱状改良工法',
  ] as const,
};

/** 手入力用の工法（METHOD_1 の下に METHOD_2）の初期値 */
export const DEFAULT_MANUAL_METHODS: ManualMethod[] = [{ name: STANDARD_METHOD1, methods: [...OPTIONS.methodName] }];
