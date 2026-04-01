# ✦ Magic Link Authentication

Passwordless authentication via one-time email magic links. No passwords. No complexity. Just click and you're in.

---

## 🏗 Project Structure

```
magic-link-auth/
├── backend/
│   ├── src/
│   │   ├── server.js          # Express entry point
│   │   ├── authRoutes.js      # API routes (request-link, verify-token, me, logout)
│   │   ├── tokenStore.js      # In-memory token store (swap for Redis in prod)
│   │   └── emailService.js    # Nodemailer email sender
│   ├── .env.example
│   └── package.json
│
└── frontend/
    ├── index.html             # Email input page
    ├── verify.html            # Magic link landing / token verification
    └── dashboard.html         # Protected dashboard (post-login)
```

---

## 🔑 Auth Flow

```
User enters email
      ↓
POST /api/auth/request-link
  → Generate 32-byte random token
  → Hash + store token with expiry (15 min)
  → Build magic link: /verify?token=<raw>&email=<email>
  → Send email (or log in dev mode)
      ↓
User clicks link → /verify.html
      ↓
POST /api/auth/verify-token
  → Hash incoming token
  → Look up in store: exists? not used? not expired?
  → Mark token as used (one-time)
  → Issue signed JWT (7-day expiry)
      ↓
Store JWT in localStorage
Redirect → /dashboard.html
```

---

## 🚀 Setup

### 1. Backend

```bash
cd backend
cp .env.example .env
# Edit .env with your settings
npm install
npm run dev      # or: npm start
```

The API runs at **http://localhost:3001**

### 2. Frontend

Serve the `frontend/` folder with any static server:

```bash
# Option A — Python
cd frontend && python3 -m http.server 3000

# Option B — Node
npx serve frontend -p 3000

# Option C — VS Code Live Server (just open index.html)
```

The UI runs at **http://localhost:3000**

---

## ⚙️ Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3001` | API port |
| `FRONTEND_URL` | `http://localhost:3000` | Magic link base URL |
| `JWT_SECRET` | — | **Change this in production!** |
| `JWT_EXPIRES_IN` | `7d` | JWT validity |
| `MAGIC_LINK_EXPIRY_MINUTES` | `15` | Token TTL |
| `EMAIL_HOST` | `smtp.gmail.com` | SMTP host |
| `EMAIL_PORT` | `587` | SMTP port |
| `EMAIL_USER` | — | SMTP username |
| `EMAIL_PASS` | — | SMTP password / app password |
| `DEV_SKIP_EMAIL` | `true` | Log link to console instead of sending |

---

## 📡 API Reference

### `POST /api/auth/request-link`
Request a magic link.

**Body:** `{ "email": "user@example.com" }`

**Response (200):**
```json
{
  "message": "If an account exists for ..., a magic link has been sent.",
  "expiresInMinutes": 15,
  "_dev": { "magicLink": "http://localhost:3000/verify?token=..." }
}
```
> `_dev.magicLink` only appears when `DEV_SKIP_EMAIL=true`

---

### `POST /api/auth/verify-token`
Verify a magic link token and receive a JWT.

**Body:** `{ "token": "<raw_token>", "email": "user@example.com" }`

**Response (200):**
```json
{
  "message": "Authentication successful.",
  "token": "<jwt>",
  "user": { "email": "user@example.com" }
}
```

**Error (401):**
```json
{ "error": "Token has expired. Please request a new link." }
```

---

### `GET /api/auth/me`
Validate session and return user info.

**Header:** `Authorization: Bearer <jwt>`

**Response (200):**
```json
{
  "user": { "email": "user@example.com" },
  "issuedAt": "2024-01-15T10:30:00.000Z"
}
```

---

### `POST /api/auth/logout`
Client-side logout instruction.

---

## 🔒 Security Notes

| Concern | Implementation |
|---|---|
| Token storage | SHA-256 hashed — plaintext never stored |
| One-time use | Token marked `used: true` immediately on validation |
| Expiry | Configurable TTL (default 15 min), enforced server-side |
| Rate limiting | 5 requests / 15 min / IP on the request-link endpoint |
| Email enumeration | Response is always the same regardless of whether email exists |
| JWT | Signed with `HS256`, configurable expiry |

---

## 🏭 Production Checklist

- [ ] Replace in-memory `TokenStore` with **Redis** (supports TTL natively + works across instances)
- [ ] Store `JWT_SECRET` in a secrets manager (AWS Secrets Manager, Vault, etc.)
- [ ] Add a **JWT blocklist** (Redis set) for logout invalidation
- [ ] Enable **HTTPS** (magic links must be sent over HTTPS in production)
- [ ] Replace `localStorage` with **httpOnly cookies** for JWT storage
- [ ] Add **CSRF protection** if using cookies
- [ ] Set up a real SMTP provider (SendGrid, Postmark, AWS SES)
- [ ] Add user persistence (database) to associate emails with accounts
- [ ] Enable `NODE_ENV=production` and disable `DEV_SKIP_EMAIL`
- [ ] Add request logging (Winston, Pino)

---

## 🛠 Tech Stack

- **Backend:** Node.js, Express, Nodemailer, jsonwebtoken, express-rate-limit
- **Frontend:** Vanilla HTML/CSS/JS (zero framework dependencies)
- **Fonts:** Instrument Serif + DM Sans (Google Fonts)
