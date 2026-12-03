# Hostinger Deployment Guide — Real Estate Web App

This guide provides exact, production-verified deployment instructions for hosting **Real Estate Web App** on Hostinger.

> **CRITICAL ARCHITECTURAL NOTICE**:
> Real Estate Web App is a **full-stack Node.js and TypeScript application** with real backend APIs, database persistence, secure bcrypt authentication, and media upload storage.
>
> **DO NOT upload this application as raw static files into `public_html` on a shared PHP-only hosting plan.** Standard shared hosting plans that only execute PHP/HTML cannot run Node.js backend servers or persistent API routes without Node.js runtime support.

---

## 1. Verifying Hostinger Plan Compatibility

Before deploying, verify which type of hosting plan you possess in your Hostinger hPanel:

### Option A: Hostinger Cloud Hosting or Business Web Hosting (with Node.js Application feature)
- In **hPanel**, search for **Node.js** under **Advanced** or **Website Configuration**.
- If the **Node.js Selector / Node.js Applications** tool is present, your plan supports running Node.js server applications.

### Option B: Hostinger VPS (Virtual Private Server) — *Recommended for Enterprise Scale*
- Any Hostinger KVM VPS plan (e.g. KVM 1, KVM 2, or KVM 4) running Ubuntu 22.04 LTS or 24.04 LTS.
- Provides complete root control, PM2 process management, automated SSL, custom domain reverse proxy, and persistent MySQL database servers.

---

## 2. Deploying to Hostinger via Node.js Application (hPanel)

If your plan has the hPanel **Node.js** app installer:

### Step 1: Prepare the Project Archive
1. Download the project ZIP from AI Studio.
2. Extract the ZIP locally. Ensure you do not commit any secret `.env` files.

### Step 2: Upload Files via File Manager
1. In Hostinger **hPanel**, go to **File Manager**.
2. Navigate to your website's home directory (e.g. `/home/u123456789/real-estate-app`).
3. Upload the project files (including `package.json`, `server.ts`, `vite.config.ts`, `src/`, `server/`, `database/`, etc.).
4. Ensure the `data/` and `uploads/` directories exist and have read/write permissions (`755` or `775`).

### Step 3: Configure Node.js in hPanel
1. In hPanel, open **Node.js**.
2. Click **Create Application**.
3. Set the following parameters:
   - **Node.js version**: `20.x` or `22.x` (LTS).
   - **Application root**: Path where files were uploaded (e.g. `/home/u123456789/real-estate-app`).
   - **Application URL**: Your domain (e.g. `https://yourdomain.com`).
   - **Application startup file**: `server.ts` or compiled `server.js` (or start command: `npm run start`).
4. Click **Create**.

### Step 4: Install Dependencies & Build
1. In the Node.js application management panel, click **NPM Install**.
2. Open the **Terminal** or SSH into your account and run:
   ```bash
   cd /home/u123456789/real-estate-app
   npm install
   npm run build
   ```

### Step 5: Configure Environment Variables
Create a `.env` file in the application root directory with:
```ini
NODE_ENV="production"
PORT=3000
APP_URL="https://yourdomain.com"
JWT_SECRET="generate-a-secure-random-64-character-jwt-key"
DB_DRIVER="sqlite_persistent"
```

### Step 6: Start Application
Click **Restart** in the Node.js panel. Test your live domain in your browser.

---

## 3. Deploying to a Hostinger KVM VPS (Ubuntu 22.04 / 24.04 LTS)

This is the industry-standard deployment path for high-performance production workloads.

### Step 1: Connect to VPS via SSH
```bash
ssh root@YOUR_VPS_IP
```

### Step 2: Install Node.js, Git & PM2
```bash
# Update repositories
apt update && apt upgrade -y

# Install Node.js 20.x LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs nginx git

# Verify installation
node -v   # Should be v20.x
npm -v

# Install PM2 Process Manager globally
npm install -g pm2
```

### Step 3: Clone or Upload Project
```bash
mkdir -p /var/www/real-estate-app
cd /var/www/real-estate-app

# Clone from Git or upload extracted files via SFTP / SCP:
# scp -r * root@YOUR_VPS_IP:/var/www/real-estate-app/
```

### Step 4: Install Dependencies & Build Frontend
```bash
cd /var/www/real-estate-app
npm install
npm run build
```

### Step 5: Configure Environment Variables
```bash
cp .env.example .env
nano .env
```
Populate your production `.env` with a secure `JWT_SECRET` and your live domain.

### Step 6: Configure MySQL (Optional Hostinger Database)
If using MySQL instead of the built-in persistent storage engine:
```bash
# Install MySQL Server
apt install -y mysql-server
mysql_secure_installation

# Create Database and User
mysql -u root -p
```
```sql
CREATE DATABASE real_estate_app CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'realestate_user'@'localhost' IDENTIFIED BY 'StrongPasswordHere!';
GRANT ALL PRIVILEGES ON real_estate_app.* TO 'realestate_user'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```
Import the schema:
```bash
mysql -u realestate_user -p real_estate_app < database/schema.sql
```

### Step 7: Launch Application with PM2
```bash
# Start server process with PM2
pm2 start "npm run start" --name "real-estate-app"

# Configure PM2 to auto-start on server boot
pm2 startup
pm2 save
```

### Step 8: Configure Nginx Reverse Proxy & Free Let's Encrypt SSL
Create Nginx configuration:
```bash
nano /etc/nginx/sites-available/real-estate-app
```
Add:
```nginx
server {
    listen 80;
    server_name yourdomain.com www.yourdomain.com;

    client_max_body_size 50M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
Enable site and install SSL certificate:
```bash
ln -s /etc/nginx/sites-available/real-estate-app /etc/nginx/sites-enabled/
nginx -t
systemctl restart nginx

# Install Certbot for Free SSL
apt install -y certbot python3-certbot-nginx
certbot --nginx -d yourdomain.com -d www.yourdomain.com
```

---

## 4. Enterprise Platform Requirements on Hostinger

- **Outbound HTTPS for Live Exchange Rates**: Ensure your Hostinger VPS or Node.js container allows outbound HTTPS requests to `https://open.er-api.com` for live multi-currency rates (`USD`, `GBP`, `EUR`, `AED`, `SAR`, `PKR`, `CAD`, `AUD`, etc.). If external access is temporarily unavailable, the platform automatically serves cached rates from `/data/database.json` without errors.
- **Persistent Storage Permissions**: Ensure `data/`, `data/backups/`, and `uploads/` (`uploads/public/`, `uploads/private/`, `uploads/media/`) remain writable (`chmod -R 755 data uploads`) by the Node.js process user.
- **Database Schema & Seeding**:
  - Import `/database/schema.sql` into your Hostinger MySQL / MariaDB database.
  - Run `npx tsx server/export-mysql.ts` whenever exporting local JSON records into `/database/seed-data.sql` for MySQL migration.

---

## 5. Post-Deployment Verification Checklist

1. **First-Run Wizard & Branding**: Visit `https://yourdomain.com/admin`, sign in as Super Admin, and configure your company name, logo, contact details, and base currency.
2. **Global Currency Switcher**: Switch currencies in the top Navbar (`USD`, `GBP`, `EUR`, `AED`, `SAR`, `PKR`, `CAD`, `AUD`) and confirm property prices convert cleanly while original deal/listing currencies remain intact.
3. **PDF Brochure Generator**: Open any property detail page and click **Download Property Brochure** to verify image embedding, QR code generation, and A4 multi-page export.
4. **Website & Page Builder**: Test theme scope customization (`public`, `client`, `agent`, `employee`, `admin`, `superadmin`) and dynamic page creation (`/p/:slug`) from the Admin Console.
5. **RBAC & Operational Portals**: Create a custom role with scoped modules, assign a test user, and verify `/agent`, `/employee`, and `/client` portal isolation.
6. **Backups**: Use **Settings -> Backups** or cron to back up `/var/www/real-estate-app/data` and `/var/www/real-estate-app/uploads` regularly.

