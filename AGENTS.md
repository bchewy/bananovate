# Repository Guidelines

## Project Structure & Module Organization
- `src/app` contains Next.js App Router routes (e.g., `page.tsx`, `layout.tsx`, `app/api`).
- `src/components`, `src/hooks`, and `src/lib` hold shared UI, hooks, and utilities.
- `public/` stores static assets.
- `convex/` contains backend functions and schema; `convex/_generated/` is auto-generated.
- `kaelan/` is a standalone Vite/Three playground with its own `package.json`, assets, and scene scripts.

## Build, Test, and Development Commands
- `npm run dev`: run Next.js + Convex in parallel for local development.
- `npm run dev:next`: start the Next.js dev server only.
- `npm run dev:convex`: start the Convex dev backend only.
- `npm run build`: deploy Convex and build the Next.js app.
- `npm run start`: run the production Next.js server.
- `npm run lint`: run ESLint (Next + TypeScript rules).
- `cd kaelan && npm run dev|build|preview`: work with the 3D playground.

## Coding Style & Naming Conventions
- TypeScript + React with strict mode enabled (`tsconfig.json`).
- 2-space indentation, double quotes, semicolons; follow existing file patterns.
- Route segments use descriptive folder names (e.g., `src/app/room-3d`, `src/app/makeover`).
- Components use PascalCase; hooks use `useX` naming.
- Prefer absolute imports via the `@/` alias (maps to `src/`).

## Testing Guidelines
- No repo-wide test runner configured; rely on `npm run lint` and manual QA in the browser.
- 3D asset checks live in `kaelan/scene` (e.g., `node kaelan/scene/testAllModels.js`).
- If you add tests, document the command in this file.

## Commit & Pull Request Guidelines
- History is mixed; keep commits short and present-tense. Optional `type:` prefixes like `feat:` or `fix:` are acceptable.
- PRs should include: summary, testing notes/steps, and screenshots for UI changes.
- Call out Convex schema changes and any required migration steps.

## Configuration & Secrets
- Store local env values in `.env.local`; `.env*` files are git-ignored.
- Convex config lives under `convex/` and should be managed via the Convex CLI.
