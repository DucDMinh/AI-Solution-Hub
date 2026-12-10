import type { SheetCell, SheetRowData } from '../sheet/grid';

/**
 * Lưới mô phỏng `spreadsheets.get` (includeGridData) cho hai tab Cụm tin và Deal (CR-035).
 * Ngày là serial 46365 (= 2026-12-09). Link của deal có cả hai dạng đã soi trên sheet thật:
 * công thức HYPERLINK chỉ có PLAIN_TEXT (không có `hyperlink`) và công thức kèm `hyperlink`.
 */
export const DIGEST_DAY = 46365;

export const CLUSTER_HEADER: string[] = [
  'Ma Cum Tin', 'Ngay cap nhat', 'Tieu de Cum Tin', 'So deal trong cum',
  'Tong quan Anh API', 'Tong quan Chat & Sub', 'Bai Tong Hop Chi Tiet (URL)',
];

export const DEAL_HEADER: string[] = [
  'Ma Cum Tin', 'Ngay cap nhat', 'Nhom', 'Nha cung cap', 'Ten Deal / Chuong trinh', 'Gia goc (USD)',
  'Gia sau giam / Uu dai', '% Tiet kiem', 'Chi tiet giam gia & Cach nhan', 'Dieu kien & Han dung', 'Link Deal',
];

const text = (value: string): SheetCell => ({ formattedValue: value, effectiveValue: { stringValue: value } });
const number = (value: number, shown: string): SheetCell => ({ formattedValue: shown, effectiveValue: { numberValue: value } });
const serialDate = (): SheetCell => ({ formattedValue: '09/12/2026', effectiveValue: { numberValue: DIGEST_DAY } });
const formulaLink = (formulaValue: string, label: string): SheetCell => ({
  formattedValue: label, effectiveValue: { stringValue: label }, userEnteredValue: { formulaValue },
});
const row = (...cells: SheetCell[]): SheetRowData => ({ values: cells });
const headerRow = (labels: string[]): SheetRowData => row(...labels.map(text));

export const CLUSTER_GRID: SheetRowData[] = [
  headerRow(CLUSTER_HEADER),
  row(text('Cum tin #1'), serialDate(), text('Tieu de 1'), number(2, '2'),
    text('Tong quan anh 1'), text('Tong quan chat 1'), text('Bai tong hop 1 https://ex.example/a')),
  {},
  row(text('Cum tin #2'), serialDate(), text('Tieu de 2'), number(1, '1'), text('Tong quan anh 2')),
];

export const DEAL_GRID: SheetRowData[] = [
  headerRow(DEAL_HEADER),
  row(text('Cum tin #1'), serialDate(), text('Anh (API)'), text('Runware API'), text('FLUX.2'),
    text('$0.0011'), text('0.11'), number(0.5, '50.0%'), text('Cach nhan'), text('Dieu kien'),
    formulaLink('=HYPERLINK("https://runware.ai/flux", "Runware")', 'Runware')),
  row(text('Cum tin #1'), serialDate(), text('Chat & Sub'), text('Kie.ai'), text('Claude'),
    text('1.6'), text('3.6'), number(0.6, '60.0%'), text('Giam 60%'), text('3rd party'),
    {
      formattedValue: 'Kie.ai',
      effectiveValue: { stringValue: 'Kie.ai' },
      userEnteredValue: { formulaValue: '=HYPERLINK("https://kie.ai/deal", "Kie.ai")' },
      hyperlink: 'https://kie.ai/deal',
    }),
  row(text('Cum tin #1'), serialDate(), text('Anh (API)'), text('Mage'), text('mango-v4'),
    text('0.024'), text('0.02'), text('17%'), text('Gems'), text('Trial'),
    formulaLink('=HYPERLINK("javascript:alert(1)", "Bad")', 'Bad')),
  row(text('Cum tin #9'), serialDate(), text('Chat & Sub'), text('Groq'), text('Llama'),
    text('0'), text('0'), text('N/A'), text('Free'), text('Gioi han'),
    text('https://groq.example/x')),
  {},
  row(text('Tổng cộng'), number(4, '4')),
];
