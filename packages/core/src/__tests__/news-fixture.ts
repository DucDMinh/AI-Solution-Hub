/**
 * Dữ liệu mẫu đúng theo file Excel "Tin tức" (CR-023): header không dấu, ngày là số serial
 * 46365 (= 2026-12-09), `N/A` ở ô F2 của tab ảnh, và một dòng `Tổng cộng` cuối mỗi tab.
 * Hình dạng dữ liệu giống kết quả `valueRenderOption=UNFORMATTED_VALUE` của Sheets API:
 * ngày/giá là number, ô chữ là string.
 */
const DAY = 46365;

export const NEWS_IMAGE_HEADER: unknown[] = [
  'Ngay cap nhat', 'Nha cung cap / Nen tang', 'Model', 'Loai (Deal / API Pricing)', 'Don gia (USD/anh)',
  'Chi phi du tinh 100 anh (USD)', 'Uu dai / Giam gia', 'Dieu kien & Luu y', 'Nguon',
];

export const NEWS_IMAGE_ROWS: unknown[][] = [
  [DAY, 'Runware (Startup / Secret Deal)', 'Tat ca model API', 'Deal Credit', 0, 'N/A', 'Tang toi $1,000 free API credits (Credit for Startups) hoac $500/thang', 'Can email cong ty / MVP thuc te', 'Credit for Startups'],
  [DAY, 'Runware API', 'FLUX.2 [klein] 4B', 'API Pricing', 0.0011, 0.11, 'Re nhat phan khuc API open-weight', 'Toc do cao, phu hop draft', 'Runware Alternative'],
  [DAY, 'Runware API', 'SDXL (Juggernaut / Pony / Illustrious)', 'API Pricing', 0.0026, 0.26, 'Ho tro 400K+ model CivitAI & LoRA', 'Goi qua API, khong phai Web UI', 'Lumenfall'],
  [DAY, 'Replicate', 'flux-schnell', 'API Pricing', 0.003, 0.3, 'Pay-per-use', 'Uy tin cao', 'Stork.ai'],
  [DAY, 'OpenRouter / OpenAI API', 'gpt-image-2 (Low 1024x1024)', 'API Pricing', 0.006, 0.6, 'Giam 50% neu dung OpenAI Batch API 24h', 'Chua gom phi doc anh tham chieu ($8/1M input tokens)', 'OpenRouter Blog'],
  [DAY, 'Runware API', 'Ideogram 4.6 (Very Low, <=2K)', 'API Pricing', 0.008, 0.8, 'Thap nhat cho Ideogram', 'Phu hop anh co chu', 'Runware Pricing'],
  [DAY, 'Mage API', 'gpt-image-2 (mac dinh)', 'Deal + API Pricing', 0.009, 0.9, 'Re hon Civitai 14 Buzz ~36%; tang 300 Gems mien phi cho TK moi (~33 an', '9 Gems/anh; Gems mua le han 90 ngay', 'Mage.space Docs'],
  [DAY, 'APIMODELS', 'gpt-image-2 (Lite)', 'Deal + API Pricing', 0.01, 1, 'Tang $0.20 trial credit (~20 anh Lite)', 'Thanh toan Stripe/PayPal/Alipay', 'APIMODELS'],
  [DAY, 'OpenAI API', 'gpt-image-2.5-sunburst (Medium)', 'API Pricing', 0.013, 1.3, 'Doi 2.5 moi hon, re hon Civitai 14 Buzz', 'Muc Low chi $0.006/anh', 'CostGoat'],
  [DAY, 'Civitai API', 'gpt-image-2', 'API Pricing', 0.014, 1.4, '14 Buzz/anh (1,000 Buzz = $1)', 'Hoi neu dang xuat o muc Medium', 'Civitai Dev'],
  [DAY, 'DeepInfra', 'FLUX.2 [pro]', 'API Pricing', 0.015, 1.5, 'Giam 50% so voi gia goc ($0.03)', 'Khong luu prompt', 'MOVCL'],
  [DAY, 'Kie.ai', 'Nano Banana 2.1 (1K)', 'Deal + API Pricing', 0.018, 1.8, 'Giam 40.5% - 46.4% so voi goc ($0.0336) khi nap goi +10% bonus', '3rd party API', 'Kie.ai'],
  [DAY, 'Mage API', 'mango-v4 (1K / mac dinh 2K)', 'Deal + API Pricing', 0.024, 2.4, 'Tang 300 Gems mien phi TK moi', '24 Gems (1K) / 42 Gems (2K), dat hon Civitai 14 Buzz', 'Mage.space Mango'],
  ['Tổng cộng', 13, '', 'Thấp nhất', 0, 0.11],
];

export const NEWS_CHAT_HEADER: unknown[] = [
  'Ngay cap nhat', 'Nha cung cap / Goi', 'Model / Pham vi', 'Loai (API Token / Subscription)',
  'Gia Input (/1M) hoac Thang (USD)', 'Gia Output (/1M) (USD)', 'Chi phi du tinh (1M In+1M Out hoac /Thang)',
  'Uu dai / Giam gia', 'Luu y & Rui ro', 'Nguon',
];

export const NEWS_CHAT_ROWS: unknown[][] = [
  [DAY, 'OpenRouter', 'openrouter/free (25+ model)', 'API Token', 0, 0, 0, 'Free 50 req/ngay (1,000 req/ngay neu da nap $10); startup xin toi $3,0', 'Chinh hang aggregator uy tin', 'OpenRouter Free'],
  [DAY, 'Groq', 'Open models (Qwen 3.8, GPT OSS...)', 'API Token', 0, 0, 0, 'Free 30 req/phut, 1,000 req/ngay', 'Gioi han 200K tokens/ngay', 'Credit for Startups'],
  [DAY, 'SiliconFlow', '200+ model mo (muc thap nhat)', 'API Token', 0.04, 0.06, 0.1, 'Tang $1 credit mien phi cho tai khoan moi', 'Gia khoi diem thap nhat', 'DigitalOcean'],
  [DAY, 'DeepInfra', 'Open-weight (Qwen, DeepSeek...)', 'API Token', 0.098, 0.294, 0.392, 'Re hon ~74% so voi Together/Fireworks', 'Khong luu va khong train tren prompt', 'Off Grid AI'],
  [DAY, 'DeepSeek API', 'DeepSeek (gio thap diem)', 'API Token', 0.15, 0.6, 0.75, 'Giam 50% so voi gio cao diem ($0.30/$1.20)', 'Du lieu xu ly tai TQ, can xin opt-out train', 'Off Grid AI'],
  [DAY, 'Kie.ai', 'GPT-6.2 Sol', 'API Token', 0.6, 3, 3.6, 'Giam 70% so voi gia goc ($2.00/$10.00)', '3rd party API, can nhac du lieu nhay cam', 'Kie.ai'],
  [DAY, 'Kie.ai', 'Gemini 4 Hydrogen', 'API Token', 0.6, 3, 3.6, 'Giam 60% so voi gia goc ($1.50/$7.50)', '3rd party API', 'Kie.ai'],
  [DAY, 'Kie.ai', 'Claude Opus 5.5', 'API Token', 1.6, 8, 9.6, 'Giam 60% so voi gia goc ($4.00/$20.00)', '3rd party API', 'Kie.ai'],
  [DAY, 'Perplexity qua GamsGo', 'Perplexity Pro', 'Subscription', 4.09, 0, 4.09, 'Giam ~79.5% so voi goc ($20/thang)', 'Rui ro tai khoan chia se/reseller', 'GamsGo Blog'],
  [DAY, 'Off Grid AI Boost', 'Qwen 3.8, DeepSeek V4.1 Flash', 'Subscription', 7.99, 0, 7.99, 'Giam toi 50% goi API key co dinh', 'Cam ket khong luu/train prompt', 'Off Grid AI'],
  [DAY, 'Perplexity Education Pro', 'Perplexity Pro (.edu)', 'Subscription', 10, 0, 10, 'Giam 50% chinh hang (goc $20/thang)', 'Yeu cau xac minh email giao duc', 'GamsGo Blog'],
  [DAY, 'NanoGPT PRO', 'Da model mo', 'Subscription', 12, 0, 12, '60M input tokens/tuan (~240M/thang)', 'Phu hop prompt dau vao dai', 'Off Grid AI'],
  ['Tổng cộng', 12],
];
