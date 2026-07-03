# Yukthi Properties API (TypeScript)

Express 5 + Mongoose API for admin, website, and vendor clients.

## Requirements

- Node.js 20+
- MongoDB
- Redis (subscription jobs; optional in local dev)
- Environment variables (see `.env.example` if present)

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start API with hot reload (`tsx watch`) |
| `npm run build` | Emit JavaScript to `dist/` (`tsc --noCheck`) |
| `npm run build:check` | Full compile + type-check (stricter; fix errors over time) |
| `npm start` | Run compiled `dist/index.js` (production) |
| `npm run typecheck` | Type-check without emitting (`tsc --noEmit`) |

## Project layout

```
backend/
├── config/          # DB, mail, Razorpay, Cloudinary, Firebase
├── constants/       # Shared enums / permission keys
├── controller/      # admin | website | vendor handlers (*.controller.ts)
├── jobs/            # Cron / queue workers
├── middleware/      # Auth, upload, errors
├── models/          # Mongoose schemas (*.model.ts)
├── routes/          # Express routers (*.routes.ts)
├── services/        # Business logic (*.service.ts)
├── types/           # Shared TS types (Express extensions, API shapes)
├── utils/           # Pure helpers
└── index.ts         # Application entry
```

## TypeScript conventions

- **Models:** `user.model.ts` exports document interface + `mongoose.model()`
- **Services:** stateless functions; accept typed query records
- **Controllers:** thin layer; use `asyncHandler` + `Request`/`Response` types
- **Routes:** mount controllers only; no business logic
- **Shared types:** `types/express.d.ts` (auth on `req.user`), `types/api.ts`, `types/helpers.ts`

### Strict typing (incremental)

`npm run typecheck` enforces types across the codebase. Use `npm run build` for production emit while tightening types incrementally (`build:check` when ready for zero-error CI).

## Production (PM2)

```bash
npm run build
pm2 start ecosystem.config.js
```

`ecosystem.config.js` runs `dist/index.js`.

## Notes

- Frontends (`admin/`, `backend/src/`) are **not** part of this package — API only.
- Razorpay client is lazy-loaded via `getRazorpay()` so missing keys do not crash dev boot.
