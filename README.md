# Advanced Web - Task Manager (Kanban)

Du an nay la mot ung dung full-stack quan ly cong viec theo mo hinh Kanban (tuong tu Trello), gom 2 phan:

- Backend (Node.js + Express + TypeScript)
- Frontend (React + Vite + TypeScript)

Ung dung ho tro quan ly workspace/board/list/card, xac thuc nguoi dung, thong bao, realtime voi Socket.IO, email verification, OAuth2 va tai lieu API bang Swagger.

## 1. Kien Truc Du An

```
Advanced_Web/
|- Backend/   # REST API + realtime + DB layer
|- Frontend/  # Web UI
```

### Backend

- Runtime: Node.js, Express, TypeScript
- Database: PostgreSQL + TypeORM
- Cache/session data: Redis
- Auth: JWT (access token + refresh token cookie)
- Realtime: Socket.IO
- Docs: Swagger tai `/api/docs`
- Tich hop ngoai: SMTP (email), Google OAuth2, Cloudinary

### Frontend

- React 19 + TypeScript
- Vite
- Tailwind CSS v4
- React Router
- Zustand
- Axios + Socket.IO client

## 2. Yeu Cau Moi Truong

- Node.js 20+
- pnpm 10+
- PostgreSQL
- Redis

Khuyen nghi su dung:

- Node.js LTS moi (vd: 22.x)
- PostgreSQL 14+
- Redis 6+

## 3. Cai Dat Nhanh

### Buoc 1: Clone va cai dependencies

```bash
cd Backend
pnpm install

cd ../Frontend
pnpm install
```

### Buoc 2: Tao file env

#### Backend

Copy `Backend/.env.example` thanh `Backend/.env`, sau do dien gia tri.

Gia tri tham khao cho local:

```env
# Server
PORT=3000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
BACKEND_URL=http://localhost:3000

# Postgres
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=123456
DB_NAME=task_manager

# SSL DB (de trong local)
DB_SSL=false
DB_SSLMODE=
DB_SSL_REJECT_UNAUTHORIZED=false

# Redis
REDIS_URL=redis://localhost:6379

# JWT
JWT_SECRET=your_jwt_secret
JWT_REFRESH_SECRET=your_refresh_secret
JWT_EXPIRES_IN=30m

# SMTP
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password

# Google OAuth2
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_REDIRECT_URI=http://localhost:3000/auth/google/callback

# Cloudinary
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

Luu y:

- Code backend dang su dung `REDIS_URL` (vi du: `redis://localhost:6379`).
- Trong `Backend/.env.example` co cac bien `REDIS_HOST/REDIS_PORT/REDIS_PASSWORD`; neu dung kieu nay, can chuyen thanh URL hoac cap nhat code cho dong bo.

#### Frontend

Tao file `Frontend/.env`:

```env
VITE_API_URL=http://localhost:3000
```

## 4. Chay Du An (Development)

Mo 2 terminal:

### Terminal 1 - Backend

```bash
cd Backend
pnpm dev
```

### Terminal 2 - Frontend

```bash
cd Frontend
pnpm dev
```

Sau khi chay:

- Frontend: http://localhost:5173
- Backend API: http://localhost:3000
- Swagger docs: http://localhost:3000/api/docs

## 5. Scripts Quan Trong

### Backend (`Backend/package.json`)

- `pnpm dev`: chay server development
- `pnpm build`: build TypeScript ra `dist`
- `pnpm start`: chay ban build
- `pnpm lint`: chay ESLint
- `pnpm seed:rbac`: seed roles/permissions
- `pnpm seed:listcard`: seed du lieu list/card mau

### Frontend (`Frontend/package.json`)

- `pnpm dev`: chay Vite dev server
- `pnpm build`: build production
- `pnpm preview`: preview ban build
- `pnpm lint`: chay ESLint

## 6. Seed Du Lieu Backend

Sau khi DB ket noi thanh cong va backend da cai dependencies:

```bash
cd Backend
pnpm seed:rbac
pnpm seed:listcard
```

## 7. Luu Y Van Hanh

- Backend dang de `synchronize: true` trong TypeORM DataSource, phu hop cho dev/test. Khong nen dung cho production.
- CORS + Socket.IO dang dung `FRONTEND_URL`; dam bao bien nay khop domain frontend.
- Luong OAuth2 can dung `GOOGLE_REDIRECT_URI` khop endpoint backend `/auth/google/callback`.
- Refresh token duoc luu trong cookie `httpOnly`; frontend can goi API voi `withCredentials: true` (da cau hinh san).

## 8. Build Production

### Backend

```bash
cd Backend
pnpm build
pnpm start
```

### Frontend

```bash
cd Frontend
pnpm build
pnpm preview
```

## 9. Tinh Nang Chinh

- Dang ky / dang nhap / refresh token / reset password
- Xac minh email
- Dang nhap Google OAuth2
- Quan ly workspace va member
- Quan ly board, list, card, comment, label
- Realtime cap nhat board
- He thong thong bao

## 10. Goi Y Quyen Truy Cap Team

- Dung branch rieng cho moi feature
- Chay `pnpm lint` truoc khi tao pull request
- Neu can test API nhanh, vao Swagger tai `/api/docs`

---

Neu ban muon, co the bo sung them:

- Docker Compose cho Postgres + Redis + app
- CI workflow (lint/build/test)
- API collection (Postman/Bruno)
