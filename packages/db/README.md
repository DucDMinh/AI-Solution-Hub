# @aih/db

Drizzle ORM schema + versioned migrations + Postgres client (`pg`) cho AI Solutions Hub.

## Cấu trúc

```
packages/db/
├── drizzle.config.ts          # Cấu hình drizzle-kit (schema, out, dialect)
├── drizzle/
│   ├── 0001_auth.sql          # Migration: app_users, auth_sessions (không dùng)
│   ├── 0002_solutions.sql     # Migration: ai_solutions (R-17), tag_definitions (R-18)
│   └── meta/_journal.json     # Nhịp migration đã áp (versioned)
├── src/
│   ├── index.ts               # Barrel: db, transaction, createDb, schema
│   ├── client.ts              # Singleton Pool, fail-fast nếu thiếu DATABASE_URL, helper transaction
│   ├── migrate.ts             # Chạy migration 0001→0002 theo thứ tự, cập nhật _journal.json
│   ├── seed.ts                # Seed 8 giải pháp mẫu + tag mẫu (idempotent upsert)
│   └── schema/
│       ├── index.ts
│       ├── auth.ts            # app_users, auth_sessions (không dùng)
│       ├── solutions.ts       # ai_solutions (32 trường) + index
│       └── tags.ts            # tag_definitions + unique(group_key, slug)
└── README.md
```

## Bảng auth không còn dùng (CR-004)

`app_users` và `auth_sessions` còn trong DB, kèm hash và phiên đã lưu, nhưng app không đọc/ghi.
Giữ nguyên `src/schema/auth.ts` và `0001_auth.sql`: xoá schema sẽ khiến `db:generate` sinh `DROP TABLE`.

## Biến môi trường

`DATABASE_URL` — connection string PostgreSQL. **Bắt buộc** cho `db:migrate`, `seed` và runtime client.
Không được hardcode/commit; giá trị thật nằm trong `.env.local` (git-ignored).

## Scripts

- `pnpm db:generate` — `drizzle-kit generate` (sinh SQL từ schema, không cần DB live).
- `pnpm db:migrate` — áp migration versioned `0001` → `0002` lên DB rỗng/an toàn.
- `pnpm seed` — upsert 8 giải pháp mẫu + tag mẫu (idempotent, không reset, không chứa secret).

## An toàn migration

- `0001` và `0002` chỉ tạo bảng mới + index/ràng buộc trên bảng mới (`SAFE_ADDITIVE`).
- Không có `DROP`, đổi kiểu, `SET NOT NULL` trên dữ liệu cũ, `UNIQUE/FK` trên dữ liệu cũ.
- Không chạy `db push`, `migrate reset`, seed/reset, hoặc clone dữ liệu giữa môi trường.
- Chỉ chạy `db:migrate` + `seed` trên Postgres rỗng, dùng ausschließlich cho dev/demo.
