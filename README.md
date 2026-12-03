# Real Estate Web App

A high-end, international luxury real-estate platform, worldwide property portal, CRM lead pipeline, Human Resources Management (HRM), financial deal reporting, and vetted property-services system.

Designed for luxury brokerages, property development firms, and private client groups. Ready for local development and direct production deployment on **Hostinger Cloud / VPS or Node.js application hosting**.

---

## 🌟 Key Features

1. **Brand Identity & Global Portal**
   - Brand name: **Real Estate Web App**.
   - Clean, restrained luxury editorial design (Charcoal, Ivory, and Restrained Champagne Gold).
   - Fully international: Configurable currencies, measurement units (m² or sq ft), timezones, and regional markets.
   - Interactive property map with real geographic coordinates and Google Maps platform integration.
   - Responsive hero showcase slider with touch swipe, auto-play speed, and pause controls.

2. **Listing Portal & Search Engine**
   - Properties for Sale, Luxury Rentals, Land & Acreage, Commercial Portfolios, and custom categories.
   - Multi-criteria filtering: Search query, country, category, price range, bedrooms, bathrooms, condition, internal size.
   - Masked/Approximate address setting to preserve owner privacy.
   - Inspection schedules with RSVP booking.

3. **Real Media File Uploads**
   - True persistent media uploads (replaces plain Image URLs).
   - Multi-file image and video uploads with preview, reordering, and main image designation.
   - Separation of public listing media from private identity or HR documents.

4. **Client Submissions & Client Dashboard**
   - Public registration for property owners and clients.
   - Client submission workflow: All client listings default to **Pending Review** until vetted by an authorized staff member.
   - Dedicated client dashboard: Edit drafts, track review milestones, pause or withdraw listings, and view inquiries.
   - Strict tenant isolation: Clients can only access their own properties and records.

5. **Customer Inquiries & CRM Pipeline**
   - Lead stages: `New → Contacted → Follow-Up Required → Viewing Scheduled → Negotiation → Won → Lost`.
   - Interaction history logging (Calls, Meetings, Emails, WhatsApp, Notes).
   - Lead assignment to sales agents, scheduled reminder dates.
   - CSV export for reporting and spreadsheet analytics.

6. **Users, Roles & Permission Schema**
   - Granular RBAC system across modules: Properties, CRM, HRM, Finance, Customizer, Users, Services, Settings.
   - Standard roles: Super Admin, Admin, Sales Agent, Manager, Web Developer, Marketer, Client, Tradesperson.
   - Custom roles builder with discrete Create, Read, Update, Delete, Publish, Assign, Export, and Manage actions.
   - Safety guard: Prevents deleting or demoting the last active Super Admin.

7. **HRM Module**
   - Employee directory, departments, designations, and employment statuses.
   - Onboarding task tracking and staff leave applications/approvals.
   - Performance reviews.
   - Restricted payroll records: Salary information is accessible only to Super Admin or authorized HR managers.

8. **Finance & Real Estate Deals**
   - Gross transacted asset volume strictly distinguished from actual recorded company commissions and revenue.
   - Deal recording across sales, rentals, land, and commercial transactions.
   - Expense tracking and net operating profit calculation.
   - Monthly deal timeline and CSV export.

9. **Website Live Customizer**
   - Customize branding, typography, color accents, announcement bar, hero slider, and menus from the dashboard.
   - Changes publish directly to the live site.
   - Snapshot revision history with one-click restore / rollback.

10. **Property Services & Tradesperson Coordination**
    - Architecture, renovation, smart-home automation, and maintenance trade management.
    - Public quote request system.
    - Tradesperson registration with credential review: Newly registered tradespeople remain pending until staff approval before gaining access to jobs.
    - Job messaging and quote comparison.

---

## 🚀 Quick Start (Development)

### Prerequisites
- Node.js (v18.0.0 or higher recommended, e.g. Node 20 LTS or Node 22)
- npm (v9.0.0 or higher)

### Installation
```bash
# 1. Install dependencies
npm install

# 2. Copy environment configuration
cp .env.example .env

# 3. Start development server (serves Vite and Express on port 3000)
npm run dev
```

Visit `http://localhost:3000` in your web browser.

---

## 🛠️ Production Build & Start

```bash
# Build frontend assets
npm run build

# Start production server
npm run start
```

---

## 🗄️ Database Architecture

The application includes a dual-mode persistent database:
1. **Built-in Zero-Dependency Engine**: Data is stored persistently in `data/database.json` with thread-safe atomic writes and automatic backup. No external database daemons required.
2. **Hostinger MySQL / MariaDB**: Fully compatible with MySQL 8.0+ / MariaDB 10.4+.
   - Run `npm run db:export-mysql` to generate SQL schema and data dumps (`database/schema.sql` and `database/seed-data.sql`) ready to import into Hostinger phpMyAdmin.

---

## 📚 Project Documentation

- [`docs/ADMIN_GUIDE.md`](docs/ADMIN_GUIDE.md) — Comprehensive guide to properties, staff, roles, CRM, HRM, finance, and customizer.
- [`docs/CLIENT_GUIDE.md`](docs/CLIENT_GUIDE.md) — Guide for client registrations, property submissions, and reviews.
- [`docs/HOSTINGER_DEPLOYMENT.md`](docs/HOSTINGER_DEPLOYMENT.md) — Step-by-step deployment guide for Hostinger Node.js applications or VPS.
- [`docs/INTEGRATIONS.md`](docs/INTEGRATIONS.md) — Configuration guide for Google Maps Platform, Email SMTP, and WhatsApp Business.
- [`docs/BACKUP_RESTORE.md`](docs/BACKUP_RESTORE.md) — Backup and restoration protocols for database and uploaded media.
- [`docs/SECURITY.md`](docs/SECURITY.md) — Authentication, RBAC enforcement, session security, and deployment checklist.
