# Digital-Hub Platform web app

React, TypeScript, Vite and Tailwind. Every signed in page lives inside one shell: the sidebar, the top bar and the page.

## Run it

```
npm install
npm run dev
```

Open http://localhost:5173. Calls to `/api` go to the backend on http://localhost:3000, so start the backend too. The easiest way is `npm run dev` from the root folder, which starts both.

No backend yet for your feature? Run `npm run dev:mocks` instead. Calls that have a fake answer in `src/mocks` get it; the rest still go to the backend.

Sign in with any seed account, for example `joseph.atallah@digitalhub.test` (director) or `jeneen.aboulaila@digitalhub.test` (trainee). Every seed account uses the password `Password123!`. To test another role, sign out and sign in as someone else. With `npm run dev:mocks` the same emails and password work.

In tests, `renderApp('/home', 12)` starts the app signed in as seed user 12, and `renderApp('/sign-in', null)` starts signed out.

## Checks before a PR

```
npm run lint
npm run typecheck
npm test
npm run build
npm run format:check
```

## Where things are

| Folder                | What                                                                                                                                                |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/routes.tsx`  | Every page: address, title, who can open it, sidebar menu                                                                                           |
| `src/pages/<module>/` | The pages, one folder per backend module, each owner in their own                                                                                   |
| `src/components/`     | Shared pieces: `Button`, `StatusPill`, `Table`, `SidePanel`, `ConfirmDialog`, `EmptyState`, `LoadingRows`, `ErrorState`, `FileDrop`, `ExportButton` |
| `src/api/client.ts`   | `api.get`, `api.post`, `api.put`, `api.patch`, `api.delete`, `api.download`                                                                         |
| `src/hooks/useApi.ts` | Loads data with loading, error and data states                                                                                                      |
| `src/mocks/`          | Fake API answers, one file per module                                                                                                               |

## Build a page

1. Open your page in `src/pages/<module>/` and replace the placeholder.
2. Load data with `useApi` and show it with `Table`, so loading, error and empty states come for free:

```tsx
const companies = useApi((signal) => api.get<{ data: Company[] }>('/companies', { signal }), [])

<Table
  caption="Companies"
  columns={columns}
  rows={companies.data?.data}
  rowKey={(company) => company.companyId}
  loading={companies.loading}
  error={companies.error}
  onRetry={companies.reload}
  empty={{ title: 'No companies yet', action: <Button onClick={openPanel}>Add company</Button> }}
/>
```

3. Forms go in a `SidePanel`. Anything hard to undo asks first with `ConfirmDialog`.
4. Button text says the action: "Add company", not "Submit".
