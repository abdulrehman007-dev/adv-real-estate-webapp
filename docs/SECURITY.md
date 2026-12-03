# Security Architecture & Production Hardening Guide — Real Estate Web App

This document outlines the security architecture, role-based access control (RBAC), data privacy safeguards, and production hardening checklist implemented in **Real Estate Web App**.

---

## 1. Authentication & Session Security

- **Server-Side Verification**: Authentication is enforced at the Node.js API layer on every protected endpoint (`/api/*`).
- **Cryptographic Password Hashing**: Passwords are never stored in plaintext. They are salted and hashed using `bcryptjs` with standard 10 salt rounds.
- **Session Tokens**: JSON Web Tokens (JWT) signed with a private secret (`JWT_SECRET`) with configurable expiration (default 7 days).
- **Deactivated Accounts**: Deactivated staff or client accounts are immediately rejected on all API calls, regardless of token age.

---

## 2. Role-Based Access Control (RBAC) & Protection Rules

### Backend Permission Middleware
Route authorization is verified via `requirePermission(module, action)` and `requireSuperAdmin`. Permissions cannot be bypassed by inspecting frontend JavaScript or manipulating client state.

### Last Active Super Admin Protection
To prevent accidental administrative lockout:
- The system checks active Super Admin counts before performing user role edits, status updates, or account deletions.
- If only one active Super Admin exists, the system blocks demotion, deactivation, or deletion of that user account.

---

## 3. Separation of Public vs Confidential Media

- **Public Media (`/uploads/properties/`)**:
  - Property photographs, floorplans, and cinematic video walkthroughs.
  - Served through static caching headers with sanitization of uploaded file names.
- **Confidential Documents (`/uploads/private/`)**:
  - Contains staff employment agreements, salary disclosures, client title deeds, and tradesperson liability insurance policies.
  - **Stored outside public web root**.
  - Accessible strictly through authenticated endpoint `/api/private-files/:filename`.
  - Downloads require an active session and authorized role (`Super Admin`, `Admin`, or `Manager`).

---

## 4. Client Submissions & Tenant Isolation

- **Client Submissions**:
  - All properties submitted by clients or external owners default to `pending_review`.
  - Unapproved submissions are excluded from all public search and map endpoints.
- **Tenant Isolation**:
  - Client dashboard endpoints strictly filter queries by `ownerClientId === req.user.id`.
  - A client cannot read, edit, withdraw, or pause another client's property listing, inquiries, or files.

---

## 5. HRM & Financial Privacy Protection

- **Payroll Privacy**:
  - Salary, compensation, and commission percentages are stripped and masked from employee API responses unless the requesting user possesses `Super Admin` privileges or explicit HR management rights.
- **Financial Segregation**:
  - Reports strictly separate total property transaction value from company commission revenue.

---

## 6. Production Security Checklist

Prior to final production launch on Hostinger:
- [ ] Set a strong 64-character random `JWT_SECRET` in `.env`.
- [ ] Configure HTTPS / SSL encryption (e.g. Free Let's Encrypt via Certbot or Hostinger hPanel).
- [ ] Run the First-Run Setup Wizard and customize the default Super Admin password.
- [ ] Update contact information to replace sample demo data.
- [ ] Restrict Google Maps API keys to your production domains in the Google Cloud Console.
- [ ] Verify that directory listing is disabled on your web server.
- [ ] Verify that `/uploads/private/` files cannot be downloaded without an Authorization Bearer header.
