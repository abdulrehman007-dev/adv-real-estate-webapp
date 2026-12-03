-- Global Real Estate Management Platform - Database Schema for MySQL / MariaDB (Hostinger Compatible)
-- Character Set: utf8mb4, Collation: utf8mb4_unicode_ci

CREATE DATABASE IF NOT EXISTS `real_estate_app` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `real_estate_app`;

-- 1. Company Settings
CREATE TABLE IF NOT EXISTS `company_settings` (
  `id` VARCHAR(64) PRIMARY KEY,
  `company_name` VARCHAR(255) NOT NULL,
  `brand_tagline` VARCHAR(255) DEFAULT '',
  `logo_text` VARCHAR(255) DEFAULT '',
  `logo_url` TEXT DEFAULT NULL,
  `phone` VARCHAR(64) DEFAULT '',
  `whatsapp_number` VARCHAR(64) DEFAULT '',
  `email` VARCHAR(255) DEFAULT '',
  `website_url` VARCHAR(255) DEFAULT NULL,
  `office_address` TEXT DEFAULT NULL,
  `is_demo_contact` TINYINT(1) DEFAULT 0,
  `countries_served` JSON DEFAULT NULL,
  `regions_served` JSON DEFAULT NULL,
  `default_currency` VARCHAR(16) DEFAULT 'USD',
  `currency_symbol` VARCHAR(8) DEFAULT '$',
  `supported_currencies` JSON DEFAULT NULL,
  `exchange_rate_provider` VARCHAR(32) DEFAULT 'open-er-api',
  `enabled_transaction_types` JSON DEFAULT NULL,
  `measurement_unit` VARCHAR(16) DEFAULT 'sqm',
  `timezone` VARCHAR(64) DEFAULT 'UTC',
  `date_format` VARCHAR(32) DEFAULT 'YYYY-MM-DD',
  `language` VARCHAR(16) DEFAULT 'en',
  `supported_languages` JSON DEFAULT NULL,
  `social_links` JSON DEFAULT NULL,
  `company_description` TEXT DEFAULT NULL,
  `registration_number` VARCHAR(128) DEFAULT NULL,
  `tax_number` VARCHAR(128) DEFAULT NULL,
  `license_number` VARCHAR(128) DEFAULT NULL,
  `primary_color` VARCHAR(32) DEFAULT '#171717',
  `secondary_color` VARCHAR(32) DEFAULT '#fbf8f0',
  `accent_gold` VARCHAR(32) DEFAULT '#c18941',
  `font_heading` VARCHAR(64) DEFAULT 'Playfair Display',
  `font_body` VARCHAR(64) DEFAULT 'Plus Jakarta Sans',
  `theme_style` VARCHAR(32) DEFAULT 'luxury-classic',
  `google_maps_configured` TINYINT(1) DEFAULT 0,
  `email_smtp_configured` TINYINT(1) DEFAULT 0,
  `whatsapp_api_configured` TINYINT(1) DEFAULT 0,
  `storage_provider` VARCHAR(32) DEFAULT 'local',
  `security_settings` JSON DEFAULT NULL,
  `setup_wizard_completed` TINYINT(1) DEFAULT 1,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Exchange Rates Cache
CREATE TABLE IF NOT EXISTS `exchange_rates` (
  `id` VARCHAR(64) PRIMARY KEY,
  `base_currency` VARCHAR(16) NOT NULL DEFAULT 'USD',
  `rates` JSON NOT NULL,
  `provider` VARCHAR(64) DEFAULT 'open-er-api',
  `status` ENUM('live', 'cached_fallback', 'manual') DEFAULT 'live',
  `error_message` TEXT DEFAULT NULL,
  `last_updated` DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Dynamic Roles & Permissions (RBAC)
CREATE TABLE IF NOT EXISTS `roles` (
  `id` VARCHAR(64) PRIMARY KEY,
  `name` VARCHAR(128) NOT NULL UNIQUE,
  `description` TEXT DEFAULT NULL,
  `is_system` TINYINT(1) DEFAULT 0,
  `is_active` TINYINT(1) DEFAULT 1,
  `data_scope` ENUM('all', 'own', 'assigned', 'department') DEFAULT 'assigned',
  `dashboard_access` ENUM('public', 'client', 'agent', 'employee', 'admin', 'superadmin') DEFAULT 'employee',
  `assigned_pages` JSON DEFAULT NULL,
  `permissions` JSON NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Users
CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(64) PRIMARY KEY,
  `name` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL UNIQUE,
  `phone` VARCHAR(64) DEFAULT '',
  `whatsapp_number` VARCHAR(64) DEFAULT '',
  `role` VARCHAR(128) NOT NULL,
  `custom_role_id` VARCHAR(64) DEFAULT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `is_active` TINYINT(1) DEFAULT 1,
  `department` VARCHAR(128) DEFAULT NULL,
  `designation` VARCHAR(128) DEFAULT NULL,
  `avatar_url` TEXT DEFAULT NULL,
  `bio` TEXT DEFAULT NULL,
  `specialties` JSON DEFAULT NULL,
  `languages_spoken` JSON DEFAULT NULL,
  `preferred_currency` VARCHAR(16) DEFAULT 'USD',
  `preferred_language` VARCHAR(16) DEFAULT 'en',
  `preferred_unit` VARCHAR(16) DEFAULT 'sqm',
  `saved_property_ids` JSON DEFAULT NULL,
  `last_login` DATETIME DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_users_role` (`role`),
  INDEX `idx_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Properties (Original Price & Original Currency preserved)
CREATE TABLE IF NOT EXISTS `properties` (
  `id` VARCHAR(64) PRIMARY KEY,
  `ref_number` VARCHAR(64) NOT NULL UNIQUE,
  `title` VARCHAR(255) NOT NULL,
  `slug` VARCHAR(255) NOT NULL UNIQUE,
  `listing_type` VARCHAR(64) NOT NULL,
  `category` ENUM('residential', 'commercial', 'apartment', 'house_villa', 'land_plot', 'rental', 'luxury', 'office_retail', 'industrial', 'international_investment') DEFAULT 'residential',
  `transaction_type` VARCHAR(32) DEFAULT 'sale',
  `price` DECIMAL(15, 2) NOT NULL,
  `original_price` DECIMAL(15, 2) NOT NULL,
  `original_currency` VARCHAR(16) NOT NULL DEFAULT 'USD',
  `rent_period` ENUM('weekly', 'monthly', 'yearly') DEFAULT NULL,
  `currency` VARCHAR(16) DEFAULT 'USD',
  `country` VARCHAR(128) NOT NULL,
  `region` VARCHAR(128) NOT NULL,
  `city` VARCHAR(128) NOT NULL,
  `address` TEXT NOT NULL,
  `hide_exact_address` TINYINT(1) DEFAULT 0,
  `approximate_location` VARCHAR(255) DEFAULT NULL,
  `latitude` DECIMAL(10, 7) DEFAULT NULL,
  `longitude` DECIMAL(10, 7) DEFAULT NULL,
  `property_size` DECIMAL(12, 2) DEFAULT 0,
  `land_size` DECIMAL(12, 2) DEFAULT NULL,
  `size_unit` ENUM('sqm', 'sqft', 'acres', 'hectares') DEFAULT 'sqm',
  `bedrooms` INT DEFAULT 0,
  `bathrooms` DECIMAL(4, 1) DEFAULT 0,
  `parking_spaces` INT DEFAULT 0,
  `year_built` INT DEFAULT NULL,
  `property_condition` ENUM('new', 'excellent', 'good', 'renovated', 'under_construction') DEFAULT 'excellent',
  `availability_status` ENUM('available', 'under_offer', 'sold', 'leased', 'reserved') DEFAULT 'available',
  `publication_date` DATETIME DEFAULT NULL,
  `features` JSON DEFAULT NULL,
  `specifications` JSON DEFAULT NULL,
  `status` ENUM('draft', 'pending_review', 'published', 'paused', 'archived', 'rejected') DEFAULT 'draft',
  `rejection_reason` TEXT DEFAULT NULL,
  `description` LONGTEXT DEFAULT NULL,
  `contact_agent_id` VARCHAR(64) DEFAULT NULL,
  `owner_client_id` VARCHAR(64) DEFAULT NULL,
  `owner_name` VARCHAR(255) DEFAULT NULL,
  `owner_email` VARCHAR(255) DEFAULT NULL,
  `inspection_schedule` JSON DEFAULT NULL,
  `images` JSON DEFAULT NULL,
  `videos` JSON DEFAULT NULL,
  `floor_plans` JSON DEFAULT NULL,
  `documents` JSON DEFAULT NULL,
  `featured` TINYINT(1) DEFAULT 0,
  `views_count` INT DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_prop_status` (`status`),
  INDEX `idx_prop_category` (`category`),
  INDEX `idx_prop_tx` (`transaction_type`),
  INDEX `idx_prop_city` (`city`),
  INDEX `idx_prop_price` (`original_price`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. CRM Inquiries & Leads
CREATE TABLE IF NOT EXISTS `inquiries` (
  `id` VARCHAR(64) PRIMARY KEY,
  `name` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `phone` VARCHAR(64) DEFAULT '',
  `preferred_contact` ENUM('phone', 'email', 'whatsapp') DEFAULT 'email',
  `property_id` VARCHAR(64) DEFAULT NULL,
  `property_title` VARCHAR(255) DEFAULT NULL,
  `client_user_id` VARCHAR(64) DEFAULT NULL,
  `type` VARCHAR(64) DEFAULT 'property_inquiry',
  `status` ENUM('new', 'contacted', 'follow_up_required', 'viewing_scheduled', 'negotiation', 'won', 'lost') DEFAULT 'new',
  `priority` ENUM('low', 'medium', 'high', 'vip') DEFAULT 'medium',
  `source` VARCHAR(128) DEFAULT 'Website',
  `assigned_to_user_id` VARCHAR(64) DEFAULT NULL,
  `assigned_to_name` VARCHAR(255) DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `interactions` JSON DEFAULT NULL,
  `next_follow_up_date` DATE DEFAULT NULL,
  `consent_given` TINYINT(1) DEFAULT 1,
  `message` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_lead_status` (`status`),
  INDEX `idx_lead_priority` (`priority`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Viewing Appointments
CREATE TABLE IF NOT EXISTS `viewing_appointments` (
  `id` VARCHAR(64) PRIMARY KEY,
  `property_id` VARCHAR(64) NOT NULL,
  `property_title` VARCHAR(255) NOT NULL,
  `client_user_id` VARCHAR(64) DEFAULT NULL,
  `client_name` VARCHAR(255) NOT NULL,
  `client_email` VARCHAR(255) NOT NULL,
  `client_phone` VARCHAR(64) DEFAULT '',
  `agent_user_id` VARCHAR(64) DEFAULT NULL,
  `agent_name` VARCHAR(255) DEFAULT NULL,
  `scheduled_date` DATE NOT NULL,
  `scheduled_time` VARCHAR(32) NOT NULL,
  `meeting_type` ENUM('in_person', 'video_tour', 'private_charter') DEFAULT 'in_person',
  `status` ENUM('requested', 'confirmed', 'completed', 'cancelled') DEFAULT 'requested',
  `notes` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Notifications, Dispatch Logs & Templates
CREATE TABLE IF NOT EXISTS `in_app_notifications` (
  `id` VARCHAR(64) PRIMARY KEY,
  `user_id` VARCHAR(64) DEFAULT NULL,
  `target_role` VARCHAR(128) DEFAULT NULL,
  `title` VARCHAR(255) NOT NULL,
  `message` TEXT NOT NULL,
  `category` ENUM('lead', 'property', 'appointment', 'account', 'system', 'finance') DEFAULT 'system',
  `link` VARCHAR(255) DEFAULT NULL,
  `is_read` TINYINT(1) DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notification_logs` (
  `id` VARCHAR(64) PRIMARY KEY,
  `recipient` VARCHAR(255) NOT NULL,
  `channel` ENUM('email', 'whatsapp', 'in_app') NOT NULL,
  `purpose` VARCHAR(255) NOT NULL,
  `status` ENUM('sent', 'failed', 'pending', 'not_configured') NOT NULL,
  `message` TEXT NOT NULL,
  `error_message` TEXT DEFAULT NULL,
  `timestamp` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notification_templates` (
  `id` VARCHAR(64) PRIMARY KEY,
  `template_key` VARCHAR(128) NOT NULL UNIQUE,
  `name` VARCHAR(255) NOT NULL,
  `category` ENUM('lead', 'property_approval', 'viewing', 'follow_up', 'account', 'system') DEFAULT 'system',
  `subject` VARCHAR(255) NOT NULL,
  `email_body` LONGTEXT NOT NULL,
  `whatsapp_body` TEXT NOT NULL,
  `enabled` TINYINT(1) DEFAULT 1,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. HRM Staff Directory, Attendance, Leave & Performance Reviews
CREATE TABLE IF NOT EXISTS `hrm_employees` (
  `id` VARCHAR(64) PRIMARY KEY,
  `user_id` VARCHAR(64) DEFAULT NULL,
  `role_name` VARCHAR(128) DEFAULT NULL,
  `full_name` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `phone` VARCHAR(64) DEFAULT '',
  `department` VARCHAR(128) NOT NULL,
  `designation` VARCHAR(128) NOT NULL,
  `employment_type` VARCHAR(64) DEFAULT 'full_time',
  `employment_status` VARCHAR(64) DEFAULT 'active',
  `join_date` DATE NOT NULL,
  `salary` JSON DEFAULT NULL,
  `onboarding_tasks` JSON DEFAULT NULL,
  `leave_balance` JSON DEFAULT NULL,
  `documents` JSON DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hrm_attendance` (
  `id` VARCHAR(64) PRIMARY KEY,
  `employee_id` VARCHAR(64) NOT NULL,
  `employee_name` VARCHAR(255) NOT NULL,
  `attendance_date` DATE NOT NULL,
  `check_in` VARCHAR(16) DEFAULT NULL,
  `check_out` VARCHAR(16) DEFAULT NULL,
  `status` ENUM('present', 'remote', 'half_day', 'absent', 'on_leave') DEFAULT 'present',
  `hours_worked` DECIMAL(5, 2) DEFAULT NULL,
  `notes` TEXT DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hrm_leave_records` (
  `id` VARCHAR(64) PRIMARY KEY,
  `employee_id` VARCHAR(64) NOT NULL,
  `employee_name` VARCHAR(255) NOT NULL,
  `leave_type` ENUM('annual', 'sick', 'unpaid', 'maternity_paternity') NOT NULL,
  `start_date` DATE NOT NULL,
  `end_date` DATE NOT NULL,
  `days` INT NOT NULL,
  `reason` TEXT NOT NULL,
  `status` ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
  `reviewed_by` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hrm_performance_reviews` (
  `id` VARCHAR(64) PRIMARY KEY,
  `employee_id` VARCHAR(64) NOT NULL,
  `employee_name` VARCHAR(255) NOT NULL,
  `review_period` VARCHAR(128) NOT NULL,
  `reviewer_id` VARCHAR(64) NOT NULL,
  `reviewer_name` VARCHAR(255) NOT NULL,
  `rating` TINYINT NOT NULL,
  `strengths` TEXT NOT NULL,
  `areas_for_growth` TEXT NOT NULL,
  `goals` TEXT NOT NULL,
  `review_date` DATE NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Finance Deals & Expenses (Preserves Native Transaction Currency)
CREATE TABLE IF NOT EXISTS `finance_deals` (
  `id` VARCHAR(64) PRIMARY KEY,
  `property_id` VARCHAR(64) NOT NULL,
  `property_title` VARCHAR(255) NOT NULL,
  `deal_type` VARCHAR(64) NOT NULL,
  `client_name` VARCHAR(255) NOT NULL,
  `agent_user_id` VARCHAR(64) NOT NULL,
  `agent_name` VARCHAR(255) NOT NULL,
  `currency` VARCHAR(16) NOT NULL DEFAULT 'USD',
  `transaction_value` DECIMAL(15, 2) NOT NULL,
  `commission_percentage` DECIMAL(5, 2) NOT NULL,
  `company_revenue` DECIMAL(15, 2) NOT NULL,
  `agent_commission_rate` DECIMAL(5, 2) DEFAULT NULL,
  `agent_commission_amount` DECIMAL(15, 2) DEFAULT NULL,
  `paid_amount` DECIMAL(15, 2) DEFAULT 0,
  `outstanding_amount` DECIMAL(15, 2) DEFAULT 0,
  `payment_status` ENUM('unpaid', 'partial', 'paid') DEFAULT 'unpaid',
  `payments` JSON DEFAULT NULL,
  `recorded_date` DATE NOT NULL,
  `month` VARCHAR(7) NOT NULL,
  `status` ENUM('completed', 'in_progress', 'cancelled') DEFAULT 'completed',
  `notes` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_deals_month` (`month`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `finance_expenses` (
  `id` VARCHAR(64) PRIMARY KEY,
  `title` VARCHAR(255) NOT NULL,
  `category` ENUM('marketing', 'office', 'salaries', 'legal', 'software', 'maintenance', 'other') NOT NULL,
  `amount` DECIMAL(15, 2) NOT NULL,
  `currency` VARCHAR(16) NOT NULL DEFAULT 'USD',
  `expense_date` DATE NOT NULL,
  `month` VARCHAR(7) NOT NULL,
  `recorded_by_name` VARCHAR(255) NOT NULL,
  `notes` TEXT DEFAULT NULL,
  INDEX `idx_expenses_month` (`month`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Website Builder, Theme Builder & CMS Pages / Blog / Media / Translations
CREATE TABLE IF NOT EXISTS `customizer_settings` (
  `id` VARCHAR(64) PRIMARY KEY,
  `settings_json` LONGTEXT NOT NULL,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customizer_revisions` (
  `id` VARCHAR(64) PRIMARY KEY,
  `published_at` DATETIME NOT NULL,
  `published_by_name` VARCHAR(255) NOT NULL,
  `snapshot_json` LONGTEXT NOT NULL,
  `note` VARCHAR(255) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `dynamic_pages` (
  `id` VARCHAR(64) PRIMARY KEY,
  `title` VARCHAR(255) NOT NULL,
  `slug` VARCHAR(255) NOT NULL UNIQUE,
  `status` ENUM('published', 'draft', 'unpublished') DEFAULT 'draft',
  `visibility` ENUM('public', 'authenticated', 'hidden') DEFAULT 'public',
  `show_in_nav` TINYINT(1) DEFAULT 0,
  `nav_order` INT DEFAULT 0,
  `show_header` TINYINT(1) DEFAULT 1,
  `show_footer` TINYINT(1) DEFAULT 1,
  `layout` ENUM('standard', 'full_width', 'sidebar', 'landing') DEFAULT 'standard',
  `seo_title` VARCHAR(255) DEFAULT NULL,
  `seo_description` TEXT DEFAULT NULL,
  `seo_keywords` VARCHAR(255) DEFAULT NULL,
  `featured_image` TEXT DEFAULT NULL,
  `is_default` TINYINT(1) DEFAULT 0,
  `system_route` VARCHAR(128) DEFAULT NULL,
  `sections` JSON NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `blog_posts` (
  `id` VARCHAR(64) PRIMARY KEY,
  `title` VARCHAR(255) NOT NULL,
  `slug` VARCHAR(255) NOT NULL UNIQUE,
  `excerpt` TEXT NOT NULL,
  `content` LONGTEXT NOT NULL,
  `cover_image` TEXT DEFAULT NULL,
  `category` VARCHAR(128) NOT NULL,
  `tags` JSON DEFAULT NULL,
  `author_id` VARCHAR(64) DEFAULT NULL,
  `author_name` VARCHAR(255) NOT NULL,
  `status` ENUM('published', 'draft') DEFAULT 'draft',
  `published_at` DATETIME NOT NULL,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `media_library` (
  `id` VARCHAR(64) PRIMARY KEY,
  `filename` VARCHAR(255) NOT NULL,
  `original_name` VARCHAR(255) NOT NULL,
  `url` TEXT NOT NULL,
  `media_type` ENUM('image', 'video', 'document') NOT NULL,
  `folder` VARCHAR(128) DEFAULT 'general',
  `size` BIGINT DEFAULT 0,
  `mimetype` VARCHAR(128) NOT NULL,
  `alt_text` VARCHAR(255) DEFAULT NULL,
  `uploaded_by_id` VARCHAR(64) DEFAULT NULL,
  `uploaded_by_name` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `translations` (
  `code` VARCHAR(16) PRIMARY KEY,
  `name` VARCHAR(64) NOT NULL,
  `native_name` VARCHAR(64) NOT NULL,
  `rtl` TINYINT(1) DEFAULT 0,
  `entries` JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Tradespersons & Service Jobs
CREATE TABLE IF NOT EXISTS `tradespersons` (
  `id` VARCHAR(64) PRIMARY KEY,
  `user_id` VARCHAR(64) DEFAULT NULL,
  `business_name` VARCHAR(255) NOT NULL,
  `contact_name` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `phone` VARCHAR(64) DEFAULT '',
  `trade_category` VARCHAR(64) NOT NULL,
  `license_number` VARCHAR(128) NOT NULL,
  `insurance_doc_url` TEXT DEFAULT NULL,
  `status` ENUM('pending', 'approved', 'rejected', 'suspended') DEFAULT 'pending',
  `approval_notes` TEXT DEFAULT NULL,
  `rating` DECIMAL(3, 2) DEFAULT 0.00,
  `completed_jobs_count` INT DEFAULT 0,
  `joined_at` DATE NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `service_jobs` (
  `id` VARCHAR(64) PRIMARY KEY,
  `ref_number` VARCHAR(64) NOT NULL UNIQUE,
  `title` VARCHAR(255) NOT NULL,
  `category` VARCHAR(128) NOT NULL,
  `description` LONGTEXT NOT NULL,
  `property_address` TEXT NOT NULL,
  `budget_estimate` DECIMAL(12, 2) DEFAULT NULL,
  `urgency` ENUM('routine', 'standard', 'urgent', 'emergency') DEFAULT 'standard',
  `status` ENUM('open', 'assigned', 'in_progress', 'completed', 'cancelled') DEFAULT 'open',
  `client_name` VARCHAR(255) NOT NULL,
  `client_email` VARCHAR(255) NOT NULL,
  `client_phone` VARCHAR(64) DEFAULT '',
  `assigned_tradesperson_id` VARCHAR(64) DEFAULT NULL,
  `assigned_tradesperson_name` VARCHAR(255) DEFAULT NULL,
  `quotes` JSON DEFAULT NULL,
  `documents` JSON DEFAULT NULL,
  `messages` JSON DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Audit Logs & Error Logs
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` VARCHAR(64) PRIMARY KEY,
  `user_id` VARCHAR(64) DEFAULT NULL,
  `user_name` VARCHAR(255) NOT NULL,
  `action` VARCHAR(128) NOT NULL,
  `module` VARCHAR(64) NOT NULL,
  `details` TEXT NOT NULL,
  `ip_address` VARCHAR(64) DEFAULT NULL,
  `timestamp` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `error_logs` (
  `id` VARCHAR(64) PRIMARY KEY,
  `level` ENUM('error', 'warn') NOT NULL,
  `source` VARCHAR(128) NOT NULL,
  `message` TEXT NOT NULL,
  `stack` LONGTEXT DEFAULT NULL,
  `user_id` VARCHAR(64) DEFAULT NULL,
  `timestamp` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
