# FilmFlex frontend

React + TypeScript + Vite + Tailwind CSS + shadcn/ui.

```bash
npm install
npm run dev      # http://localhost:8080 (expects the API on http://localhost:5000)
npm run build    # production build in dist/
```

Set `VITE_API_URL` in `frontend/.env` if the API runs somewhere other than `http://localhost:5000/api`.

Full setup (database, Stripe, email, seeding) is in the [main README](../README.md).
