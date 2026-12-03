# Backup & Disaster Recovery Guide — Real Estate Web App

This guide outlines scheduled backup routines, file retention, and emergency restoration procedures for **Real Estate Web App**.

---

## 1. What Needs to Be Backed Up

A complete, production-grade backup consists of two elements:
1. **The Persistent Database**: Contains company settings, user credentials, properties, leads, HRM files, financial records, tradespeople profiles, customizer settings, and audit logs.
   - Built-in engine path: `data/database.json`
   - MySQL database: `real_estate_app`
2. **Uploaded Media Files**:
   - Public listing photographs and video tours: `uploads/properties/`
   - Private confidential staff and client identity documents: `uploads/private/`

---

## 2. Automated Hostinger Backup Protocols

### Hostinger Automated Daily Backups
Hostinger Cloud Hosting and VPS plans offer automated daily snapshots:
1. In **hPanel**, navigate to **Backups**.
2. Daily snapshots are retained for 30 days.
3. You can generate an instant manual snapshot before running major updates or version migrations.

### Automated Server Cron Backup Script (VPS)
On a Hostinger VPS, establish an automated daily cron job:
```bash
#!/bin/bash
# Backup Script: /usr/local/bin/backup-realestate.sh
BACKUP_DIR="/var/backups/real-estate"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
APP_DIR="/var/www/real-estate-app"

mkdir -p $BACKUP_DIR

# 1. Archive Data & Uploads
tar -czf $BACKUP_DIR/realestate_media_$TIMESTAMP.tar.gz -C $APP_DIR data uploads

# 2. Dump MySQL database (if using MySQL)
# mysqldump -u realestate_user -p'YourPassword' real_estate_app > $BACKUP_DIR/db_$TIMESTAMP.sql

# 3. Retain backups for 14 days, delete older
find $BACKUP_DIR -type f -name "*.tar.gz" -mtime +14 -exec rm {} \;
find $BACKUP_DIR -type f -name "*.sql" -mtime +14 -exec rm {} \;

echo "Backup completed successfully at $TIMESTAMP"
```

Make it executable and add to crontab:
```bash
chmod +x /usr/local/bin/backup-realestate.sh
# Run every day at 2:00 AM
crontab -e
0 2 * * * /usr/local/bin/backup-realestate.sh >> /var/log/backup-realestate.log 2>&1
```

---

## 3. Restoring from a Backup

### Restoring Built-In Database & Uploads
```bash
# Stop application process
pm2 stop real-estate-app

# Extract backup archive
tar -xzf /var/backups/real-estate/realestate_media_YYYYMMDD_HHMMSS.tar.gz -C /var/www/real-estate-app

# Restart application
pm2 restart real-estate-app
```

### Restoring MySQL Database
```bash
mysql -u realestate_user -p real_estate_app < /var/backups/real-estate/db_YYYYMMDD_HHMMSS.sql
```

---

## 4. Hostinger Storage Quota Considerations

- **Disk Space**: High-resolution architectural photography (3-8MB each) and 4K property walkthrough videos (20-50MB each) accumulate over time.
- **Recommendations**:
  - Keep video walkthroughs compressed (MP4 H.264 / H.265 or WebM).
  - Recommended minimum plan for 500+ listings with rich media: Hostinger Cloud Startup (200GB NVMe) or Hostinger VPS KVM 2 / KVM 4.
