/**
 * TokenStore — in-memory store for magic link tokens.
 * Replace with Redis or a DB table in production.
 *
 * Schema per entry:
 *   {
 *     email: string,
 *     token: string (hashed),
 *     expiresAt: Date,
 *     used: boolean,
 *     createdAt: Date
 *   }
 */

const crypto = require("crypto");

class TokenStore {
  constructor() {
    this._store = new Map(); // key: token hash → value: record
    // Auto-cleanup expired tokens every 5 minutes
    setInterval(() => this._purgeExpired(), 5 * 60 * 1000);
  }

  /** Hash a raw token so plaintext never sits in memory. */
  _hash(token) {
    return crypto.createHash("sha256").update(token).digest("hex");
  }

  /**
   * Save a new magic link token.
   * @param {string} email
   * @param {string} rawToken  — plaintext token (returned to caller for link building)
   * @param {number} expiryMinutes
   */
  save(email, rawToken, expiryMinutes = 15) {
    const hash = this._hash(rawToken);
    const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);
    this._store.set(hash, { email, token: hash, expiresAt, used: false, createdAt: new Date() });
    return { email, expiresAt };
  }

  /**
   * Validate a raw token.
   * Returns { valid: true, email } or { valid: false, reason }
   */
  validate(rawToken) {
    const hash = this._hash(rawToken);
    const record = this._store.get(hash);

    if (!record) return { valid: false, reason: "Token not found or already used." };
    if (record.used) return { valid: false, reason: "Token has already been used." };
    if (new Date() > record.expiresAt) {
      this._store.delete(hash);
      return { valid: false, reason: "Token has expired. Please request a new link." };
    }

    // Mark as used (one-time token)
    record.used = true;
    this._store.set(hash, record);

    return { valid: true, email: record.email };
  }

  /** Remove expired / used tokens from memory. */
  _purgeExpired() {
    const now = new Date();
    for (const [hash, record] of this._store.entries()) {
      if (record.used || now > record.expiresAt) {
        this._store.delete(hash);
      }
    }
  }

  /** For debugging — count live tokens. */
  size() {
    return this._store.size;
  }
}

module.exports = new TokenStore(); // singleton
