import * as React from 'react';
import type { NewsGroupKey, NewsRowDTO } from '@aih/contracts';
import { Badge } from '@/components/ui/badge';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { NEWS_COLUMNS, newsCellText, type NewsColumn } from '@/lib/news-view';
import { ExternalLink } from '@/components/common/external-link';
import { safeHttpUrl } from '@/lib/safe-url';

/** Bảng gọn để vừa khung không cuộn ngang: chữ nhỏ, đệm hẹp, cột chữ tự xuống dòng (kể cả từ dài). */
const COMPACT = 'px-1.5! py-2! text-xs';

function cellClass(column: NewsColumn): string {
  if (column.money) return cn(COMPACT, 'text-right tabular-nums whitespace-nowrap');
  if (column.key === 'updatedOn') return cn(COMPACT, 'whitespace-nowrap');
  return cn(COMPACT, 'align-top break-words');
}

/** Link Nguồn đạt vùng chạm 44px dưới lg (responsive-web); từ lg trở lên giữ dạng chữ gọn trong bảng. */
const SOURCE_LINK_TOUCH = 'max-lg:inline-flex max-lg:min-h-11 max-lg:min-w-11 max-lg:items-center';

/** Cột Nguồn: nhãn là link khi `sourceUrl` an toàn (R-49); source trống thì nhãn lấy chính URL, còn không thì `—`. */
function sourceContent(row: NewsRowDTO, text: string): React.ReactNode {
  const url = row.sourceUrl ?? '';
  if (safeHttpUrl(url) === null) return text;
  return <ExternalLink href={url} className={SOURCE_LINK_TOUCH}>{text === '—' ? url : text}</ExternalLink>;
}

function cellContent(row: NewsRowDTO, column: NewsColumn, text: string): React.ReactNode {
  if (column.key === 'kind' && text !== '—') return <Badge variant="info">{text}</Badge>;
  if (column.key === 'source') return sourceContent(row, text);
  return text;
}

function NewsCell({ row, column }: { row: NewsRowDTO; column: NewsColumn }) {
  const text = newsCellText(row, column);
  return <TableCell className={cellClass(column)}>{cellContent(row, column, text)}</TableCell>;
}

/** Bảng một nhóm Tin tức: đúng cột nguồn của nhóm, giá căn phải, chữ dài xuống dòng. */
export function NewsTableRows({ group, rows }: { group: NewsGroupKey; rows: NewsRowDTO[] }) {
  const columns = NEWS_COLUMNS[group];
  return (
    <>
      <TableHeader>
        <TableRow>
          {columns.map((column) => (
            <TableHead key={column.key} scope="col" className={cn(COMPACT, 'leading-tight', column.money && 'text-right')}>
              {column.label}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.position}>
            {columns.map((column) => (
              <NewsCell key={column.key} row={row} column={column} />
            ))}
          </TableRow>
        ))}
      </TableBody>
    </>
  );
}
