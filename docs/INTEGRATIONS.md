# Third-Party Integrations Guide — Real Estate Web App

This document details setup instructions, credentials management, fallbacks, and troubleshooting for external integrations in **Real Estate Web App**.

---

## 1. Google Maps Platform

### Purpose
Enables dynamic interactive map tiles, geocoding of property street addresses, street view previews, and spatial pins across the global property portal.

### Built-in Graceful Fallback
If `GOOGLE_MAPS_API_KEY` is not provided, the application **automatically falls back to its built-in interactive vector coordinates canvas engine**.
- It plots real latitude and longitude coordinates.
- Displays interactive category-colored pins.
- Renders detailed preview popovers upon clicking pins.
- Clearly indicates status as **Vector Coordinates Engine Active** instead of claiming an active Google Maps connection or failing silently.

### Setup Instructions
1. Navigate to the [Google Cloud Console](https://console.cloud.google.com/).
2. Create or select a Google Cloud Project with billing enabled.
3. Enable the following APIs under **APIs & Services**:
   - **Maps JavaScript API**
   - **Geocoding API**
   - **Places API**
4. Under **Credentials**, click **Create Credentials → API Key**.
5. **Key Restrictions (Security Mandatory)**:
   - Under **Application restrictions**, select **Websites** and restrict allowed referrers to your domains (e.g. `https://yourdomain.com/*`, `https://*.yourdomain.com/*`).
   - Under **API restrictions**, restrict key usage strictly to the three enabled Maps APIs.
6. Provide the key in **Admin Settings → Google Maps API Key** or in `.env`:
   ```ini
   GOOGLE_MAPS_API_KEY="AIzaSyYourGeneratedGoogleMapsKeyHere"
   ```

---

## 2. Email SMTP Gateway

### Purpose
Automates dispatch of customer inquiry confirmations, VIP inspection booking dossiers, viewing reminders, and staff alerts.

### Status Indicators
In the CRM pipeline and notification logs, notification delivery states are honestly reported as:
- `Sent`: Successfully transmitted via authenticated SMTP gateway.
- `Not Configured`: SMTP credentials are empty; the inquiry is logged and saved in the database pipeline, and a clear configuration notice is shown.
- `Failed`: SMTP server refused connection or credentials rejected.

### Hostinger Webmail SMTP Configuration
If using Hostinger Email:
```ini
SMTP_HOST="smtp.hostinger.com"
SMTP_PORT=465
SMTP_SECURE="true"
SMTP_USER="info@yourdomain.com"
SMTP_PASSWORD="YourSecureEmailPassword"
SMTP_FROM_NAME="Real Estate Web App"
SMTP_FROM_EMAIL="info@yourdomain.com"
```

---

## 3. WhatsApp Direct & WhatsApp Cloud API

### Floating WhatsApp Concierge & Click-to-Chat Link
The floating WhatsApp button and property detail links use the editable telephone number configured in **Company Settings**:
- Automatically sanitizes the international telephone format (e.g. `+61 400 000 000` → `61400000000`).
- Generates pre-filled, URL-encoded inquiries referencing the specific property title and reference number.
- Does not require third-party subscription fees or complicated webhooks to work out-of-the-box.

### Automated WhatsApp Business API (Optional)
To send server-to-server automated notification messages through Meta WhatsApp Cloud API:
1. Register a Meta Developer Account and create a WhatsApp Business app.
2. Obtain your **Phone Number ID**, **API Token**, and **Business Account ID**.
3. Supply them in `.env`:
   ```ini
   WHATSAPP_PHONE_NUMBER_ID="your-phone-id"
   WHATSAPP_API_TOKEN="your-permanent-meta-token"
   WHATSAPP_BUSINESS_ACCOUNT_ID="your-business-id"
   ```
4. If unconfigured, the system reports status accurately as `Not Configured` and defaults to direct click-to-chat links.
