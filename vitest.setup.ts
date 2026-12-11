import { beforeEach } from 'vitest';
import { clearResourceCache } from '@/lib/use-resource';

// Cache SWR là state cấp module: xoá trước mỗi ca để kết quả test không phụ thuộc thứ tự chạy.
beforeEach(() => {
  clearResourceCache();
});
