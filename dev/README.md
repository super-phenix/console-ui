# Dev mock backend

`make dev` runs the console against a fake backend: any email/password logs you in and you browse fake data.
Nothing here is part of the production build: `src/` has no mock code, and `ng build` only bundles `src/` and
`public/` (with `public/mock/**` explicitly ignored).

## How it works

- `public/mock/environment.js` points `apiUrl` / `authUrl` at `localhost:8080`. The `mock` Angular configuration
  serves it instead of `public/environment.js` (same trick as the `local` configuration).
- `dev/mock-server/` is a dependency-free Node server (TypeScript run natively, Node >= 22.18) that fakes
  Kratos (`/kratos/...`) and the Superphenix API (`/v1/...`, `/{org}/api/spx-ctrl/...`).
- State is in memory: create/delete actions persist until the server restarts.

## Commands

| Command            | What it does                                                   |
| ------------------ | -------------------------------------------------------------- |
| `make dev`         | Mock backend (`:8080`) + UI (`:4200`), stopped together        |
| `make mock-server` | Mock backend only                                              |
| `make mock-check`  | Type-check the fixtures against the app's models               |

Ports `4200` and `8080` must be free. Set `MOCK_PORT` / `MOCK_UI_ORIGIN` for the server if you change them
(and update `public/mock/environment.js` accordingly).

## Extending

- Org/user/IAM/audit seed data lives in `dev/mock-server/fixtures.ts`; products live in `dev/mock-server/products.ts`.
  Product fixtures follow the controller views of the real backend (`console-backend/.../models/view`) and are
  typed against the app's `Product*` models.
- Routes live in `dev/mock-server/index.ts`. Unhandled `GET`s return `[]` and unhandled writes return `{}`;
  both are logged as `[mock] unhandled ...` so you can see what to add.
- Seeded products: instances (running + stopped), disks, backups (standalone + scheduled), VPCs (with peerings), subnets (with NAT
  gateway), Elastic IP (FIP + DNAT), load balancer, security group, Kubernetes cluster and SSH key.
  Snapshots, instance snapshots and buckets are not seeded yet.
- Products created from the UI only get the generic fields (`id`, `productName`, `codeAZ`), so their detail
  pages are sparse. Instance start/stop/restart do flip the seeded VM state.
