import * as React from 'react';
import type { NewsGroupKey, NewsRowDTO } from '@aih/contracts';
import { Badge } from '@/components/ui/badge';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { NEWS_COLUMNS, newsCellText, type NewsColumn } from '@/lib/news-view';

/** Bảng gọn để vừa khung không cuộn ngang: chữ nhỏ, đệm hẹp, cột chữ tự xuống dòng (kể cả từ dài). */
const COMPACT = 'px-1.5! py-2! text-xs';

function cellClass(column: NewsColumn): string {
  if (column.money) return cn(COMPACT, 'text-right tabular-nums whitespace-nowrap');
  if (column.key === 'updatedOn') return cn(COMPACT, 'whitespace-nowrap');
  return cn(COMPACT, 'align-top break-words');
}

function NewsCell({ row, column }: { row: NewsRowDTO; column: NewsColumn }) {
  const text = newsCellText(row, column);
  return (
    <TableCell className={cellClass(column)}>
      {column.key === 'kind' && text !== '—' ? <Badge variant="info">{text}</Badge> : text}
    </TableCell>
  );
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
