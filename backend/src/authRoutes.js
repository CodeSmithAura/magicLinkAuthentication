const express = require("express");
const router = express.Router();
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");

const tokenStore = require("./tokenStore");
const { sendMagicLinkEmail } = require("./emailService");

// ─── Rate limiter: max 5 magic link requests per IP per 15 minutes ───────────
const magicLinkLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: "Too many requests. Please wait before requesting another link." },
  standardHeaders: true,
  legacyHeaders: false,
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Basic email format check */
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).toLowerCase());
}

/** Generate a secure random token (32 bytes → 64 hex chars) */
function generateToken() {
  return crypto.randomBytes(32).toString("hex");
}

/** Issue a signed JWT for the authenticated user */
function issueJWT(email) {
  return jwt.sign(
    { email, iat: Math.floor(Date.now() / 1000) },
    process.env.JWT_SECRET || "fallback_secret_change_me",
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

// ─── POST /api/auth/request-link ─────────────────────────────────────────────
/**
 * Request a magic link.
 * Body: { email: string }
 * Response: 200 OK with success message (never expose whether email exists)
 */
router.post("/request-link", magicLinkLimiter, async (req, res) => {
  try {
    const { email } = req.body;

    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ error: "A valid email address is required." });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const expiryMinutes = Number(process.env.MAGIC_LINK_EXPIRY_MINUTES) || 15;

    // Generate one-time token
    const rawToken = generateToken();

    // Persist token (hashed)
    tokenStore.save(normalizedEmail, rawToken, expiryMinutes);

    // Build the magic link URL
    const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
    const magicLink = `${frontendUrl}/verify?token=${rawToken}&email=${encodeURIComponent(normalizedEmail)}`;

    // Send email (or log in dev mode)
    const emailResult = await sendMagicLinkEmail(normalizedEmail, magicLink, expiryMinutes);

    // In dev mode, include the link in the response for easy testing
    const response = {
      message: `If an account exists for ${normalizedEmail}, a magic link has been sent. Check your inbox.`,
      expiresInMinutes: expiryMinutes,
    };
    if (emailResult.devMode) {
      response._dev = { magicLink }; // only returned in dev mode
    }

    return res.status(200).json(response);
  } catch (err) {
    console.error("[request-link] Error:", err);
    return res.status(500).json({ error: "Failed to send magic link. Please try again." });
  }
});

// ─── POST /api/auth/verify-token ─────────────────────────────────────────────
/**
 * Verify a magic link token and issue a JWT session.
 * Body: { token: string, email: string }
 * Response: 200 with JWT, or 4xx with error
 */
router.post("/verify-token", async (req, res) => {
  try {
    const { token, email } = req.body;

    if (!token || !email) {
      return res.status(400).json({ error: "Token and email are required." });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({ error: "Invalid email format." });
    }

    const result = tokenStore.validate(token);

    if (!result.valid) {
      return res.status(401).json({ error: result.reason });
    }

    // Ensure token email matches claimed email
    if (result.email !== email.toLowerCase().trim()) {
      return res.status(401).json({ error: "Token does not match the provided email." });
    }

    // Issue JWT
    const jwtToken = issueJWT(result.email);

    return res.status(200).json({
      message: "Authentication successful.",
      token: jwtToken,
      user: { email: result.email },
    });
  } catch (err) {
    console.error("[verify-token] Error:", err);
    return res.status(500).json({ error: "Verification failed. Please try again." });
  }
});

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
/**
 * Protected route — validate JWT and return user info.
 * Header: Authorization: Bearer <jwt>
 */
router.get("/me", (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "No token provided." });
    }

    const token = authHeader.slice(7);
    const decoded = jwt.verify(token, process.env.JWT_SECRET || "fallback_secret_change_me");

    return res.status(200).json({
      user: { email: decoded.email },
      issuedAt: new Date(decoded.iat * 1000).toISOString(),
    });
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(401).json({ error: "Session expired. Please sign in again." });
    }
    return res.status(401).json({ error: "Invalid token." });
  }
});

// ─── POST /api/auth/logout ────────────────────────────────────────────────────
/**
 * Client-side logout — instructs the client to clear its token.
 * (With JWTs, true server-side invalidation requires a blocklist; add Redis for that.)
 */
router.post("/logout", (req, res) => {
  return res.status(200).json({ message: "Logged out. Please clear your local token." });
});

module.exports = router;
