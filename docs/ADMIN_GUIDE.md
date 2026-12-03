# Real Estate Web App — Administrator & Operations Guide

This guide details the administrative workflows and operational responsibilities for managing **Real Estate Web App**.

---

## 1. First-Run Setup Wizard

Upon first launch, or whenever accessed via the **Admin Control Center → Settings → Relaunch Setup Wizard**, the Super Admin can configure:

- **Company Identity**: Legal company name, logo, brand tagline, contact telephone, WhatsApp number, email, and primary office address.
- **International Settings**: Countries served, currency symbol, default measurement unit (Square Metres `m²` vs Square Feet `sq ft`), timezone, and language.
- **Brand Colors & Theme**: Restrained luxury palette (Charcoal, Ivory, Restrained Champagne Gold).
- **Super Admin Credentials**: Set your primary administrator email and confidential password.
- **Demo Badges**: Check the box to remove `Demo — replace before launch` badges once verified corporate data is supplied.

---

## 2. Property Portfolio Management

### Listing Categories
- **Properties for Sale**: Residential villas, mansions, and private estates.
- **Luxury Rentals**: Penthouses, seasonal leases, and executive apartments.
- **Land & Acreage**: Development parcels, acreage, private islands, and vineyards.
- **Commercial Assets**: Institutional towers, boutique retail, and office buildings.
- **Custom Categories**: Configurable from dashboard settings.

### Listing Lifecycle & Statuses
- **Draft**: Work-in-progress; visible only to creators and administrators.
- **Pending Review**: Default state for client-submitted listings; requires staff verification before public display.
- **Published**: Live on public search pages and interactive maps.
- **Paused**: Temporarily withdrawn from public view while preserving inquiries and statistics.
- **Archived**: Archived records for historical audits.

### Managing Client Submissions
1. Navigate to **Listing Portfolio**.
2. Select the **Pending Review** filter tab.
3. Review uploaded photos, property specifications, ownership details, and description.
4. Click **Approve** to immediately publish the listing, or update fields if adjustments are required.

---

## 3. Customer Inquiries & CRM Pipeline

Leads progress through seven distinct pipeline phases:
```
New → Contacted → Follow-Up Required → Viewing Scheduled → Negotiation → Won / Lost
```

### Lead Features
- **Lead Assignment**: Assign incoming leads to designated sales agents.
- **Interaction History**: Record calls, meetings, emails, and WhatsApp consultations with outcomes.
- **Next Follow-up Date**: Set calendar follow-up reminders.
- **CSV Export**: Click **Export Leads (CSV)** to generate downloadable reports.
- **Automated Notifications**: View delivery status (Sent, Failed, Pending, or Not Configured).

---

## 4. Users, Roles & Permissions

### Pre-Configured System Roles
1. **Super Admin**: Unrestricted system-wide control.
2. **Admin**: Day-to-day operations across listings, CRM, HR, and services.
3. **Sales Agent**: Manages assigned properties, inquiries, and client deals.
4. **Manager**: Oversees agent teams, listings quality, and pipeline reports.
5. **Web Developer**: Manages customizer, integrations, and technical settings.
6. **Marketer**: Manages visual customizer, featured listings, and campaigns.
7. **Client / Property Owner**: Submits and monitors private properties.
8. **Tradesperson**: Licensed contractor for property maintenance jobs.

### Custom Roles
Super Admins can create custom roles with granular CRUD/Publish/Assign/Export permissions across modules:
`properties`, `crm`, `hrm`, `finance`, `customizer`, `users`, `services`, `settings`.

> **Critical Safety Mechanism**: The system actively prevents deleting, deactivating, or demoting the last active Super Admin to ensure the platform can never become locked or orphaned.

---

## 5. Human Resources Management (HRM)

- **Staff Directory**: Profiles, departments, designations, employment types, and join dates.
- **Onboarding Checklist**: Track required regulatory certifications and task completion.
- **Leave Management**: Review staff leave applications with instant balance adjustments.
- **Performance Evaluations**: Record quarterly ratings, achievements, and development goals.
- **Confidential Payroll & Salary**:
  > **Restricted Access**: Salary and compensation records are strictly restricted to Super Admins and authorized HR managers. Unauthorized roles will see compensation fields masked.

---

## 6. Finance & Deal Reporting

Real Estate Web App enforces strict financial distinction:
- **Gross Transacted Asset Value**: The total price of transacted properties (e.g. $12,500,000 estate sale).
- **Company Net Commission / Revenue**: The actual fee or commission earned by the brokerage (e.g. 2.5% = $312,500).
- **Operating Expenses**: Recorded corporate, marketing, legal, and operational expenses.
- **Net Operating Profit**: Calculated strictly as: `Net Company Revenue - Total Expenses`.

Reports are generated exclusively from database records. Export full deal logs anytime via **Export Deals (CSV)**.

---

## 7. Website Live Customizer

The Website Customizer controls the actual live public frontend:
- **Branding**: Brand name, typography, and logo text.
- **Announcement Bar**: Enable/disable top banner and edit announcement text.
- **Hero Slider**: Manage slide images, headlines, subtitles, links, and transitions.
- **Device Viewport Simulation**: Preview changes across Desktop, Tablet, and Mobile views.
- **Revision History**: Every published configuration creates a rollback snapshot. Restore any previous revision with a single click.
