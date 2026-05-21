export type MarginDirection = "top" | "right" | "bottom" | "left";

export type MarginDirectionConfig = {
  enabled: boolean;
  value: number;
};

export type MarginFormValues = Record<MarginDirection, MarginDirectionConfig>;

export type MarginExcludeOptions = {
  excludeLogos: boolean;
  excludePageNumbers: boolean;
  excludeBackgroundLikeShapes: boolean;
  excludePlaceholdersAndLockedLikeShapes: boolean;
};

export type PptMarginSettings = {
  directions: MarginFormValues;
  excludeOptions: MarginExcludeOptions;
};

export type SlideMarginPreview = {
  slideNumber: number;
  movedShapes: number;
  excludedShapes: number;
  unchangedShapes: number;
  details: string[];
};

export type PptMarginPreviewResponse = {
  totalSlides: number;
  movedShapes: number;
  excludedShapes: number;
  unchangedShapes: number;
  slides: SlideMarginPreview[];
};

export type ExtractedSlide = {
  slideNumber: number;
  text: string;
  textBlocks: string[];
  extractedItems: ExtractedTextItem[];
  extractionWarnings: string[];
};

export type ExtractedTextSource =
  | "slide-shape"
  | "grouped-shape"
  | "table-cell"
  | "speaker-notes"
  | "slide-layout"
  | "slide-master"
  | "image";

export type ExtractedTextItem = {
  source: ExtractedTextSource;
  objectType: string;
  objectName: string | null;
  text: string;
  extracted: boolean;
  extractionFailed: boolean;
  failureReason: string | null;
  requiresOcr: boolean;
  ocrHint: string | null;
};

export type SpellcheckMatch = {
  language: "ko" | "en" | "unknown";
  message: string;
  shortMessage: string | null;
  offset: number;
  length: number;
  sentence: string | null;
  checkedText: string;
  contextText: string | null;
  contextOffset: number | null;
  contextLength: number | null;
  replacements: string[];
  ruleId: string | null;
  issueType: string | null;
  categoryId: string | null;
  categoryName: string | null;
};

export type SpellcheckStatus = {
  language: string;
  checkedTextLength: number;
  skipped: boolean;
  skippedReason: string | null;
  apiError: string | null;
  emptyResult: boolean;
};

export type SpellcheckSlideResult = ExtractedSlide & {
  matches: SpellcheckMatch[];
  spellcheckStatus: SpellcheckStatus;
};

export type CorpSearchResult = {
  corpCode: string;
  corpName: string;
  stockCode?: string;
  modifyDate?: string;
};

export type FinancialMetricKey =
  | "revenue"
  | "operatingIncome"
  | "netIncome"
  | "assets"
  | "liabilities"
  | "equity";

export type FinancialMetric = {
  key: FinancialMetricKey;
  label: string;
  value: string | null;
  currency?: string | null;
};

export type FinancialRow = {
  accountName: string;
  currentAmount: string | null;
  previousAmount: string | null;
  statementType: string;
  currency?: string | null;
};

export type FinancialResponse = {
  corpName: string;
  corpCode: string;
  year: string;
  reportCode: string;
  metrics: FinancialMetric[];
  rows: FinancialRow[];
};
