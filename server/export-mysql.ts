import fs from 'fs';
import path from 'path';
import { db } from './db.ts';

function escapeSql(val: any): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return String(val);
  if (typeof val === 'boolean') return val ? '1' : '0';
  if (typeof val === 'object') return `'${JSON.stringify(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  return `'${String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function toMysqlDate(val?: string): string {
  if (!val) return new Date().toISOString().slice(0, 19).replace('T', ' ');
  return val.slice(0, 19).replace('T', ' ');
}

function exportToMysql() {
  const data = db.get();
  const outDir = path.resolve(process.cwd(), 'database');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'seed-data.sql');

  let sql = `-- Global Real Estate Management Platform - Database Data Export
-- Generated at: ${new Date().toISOString()}
-- Compatible with MySQL 8.0+ and MariaDB 10.4+ (Hostinger VPS & Cloud)

USE \`real_estate_app\`;

SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE \`company_settings\`;
TRUNCATE TABLE \`exchange_rates\`;
TRUNCATE TABLE \`roles\`;
TRUNCATE TABLE \`users\`;
TRUNCATE TABLE \`properties\`;
TRUNCATE TABLE \`inquiries\`;
TRUNCATE TABLE \`viewing_appointments\`;
TRUNCATE TABLE \`hrm_employees\`;
TRUNCATE TABLE \`finance_deals\`;
TRUNCATE TABLE \`finance_expenses\`;
TRUNCATE TABLE \`customizer_settings\`;
TRUNCATE TABLE \`dynamic_pages\`;
TRUNCATE TABLE \`blog_posts\`;
TRUNCATE TABLE \`translations\`;
TRUNCATE TABLE \`tradespersons\`;
TRUNCATE TABLE \`service_jobs\`;
SET FOREIGN_KEY_CHECKS = 1;

`;

  // 1. Company Settings
  const cs = data.companySettings;
  sql += `INSERT INTO \`company_settings\` (\`id\`, \`company_name\`, \`brand_tagline\`, \`logo_text\`, \`logo_url\`, \`phone\`, \`whatsapp_number\`, \`email\`, \`website_url\`, \`office_address\`, \`is_demo_contact\`, \`default_currency\`, \`currency_symbol\`, \`supported_currencies\`, \`exchange_rate_provider\`, \`enabled_transaction_types\`, \`measurement_unit\`, \`timezone\`, \`language\`, \`social_links\`, \`primary_color\`, \`secondary_color\`, \`accent_gold\`) VALUES ('company-main', ${escapeSql(cs.companyName)}, ${escapeSql(cs.brandTagline)}, ${escapeSql(cs.logoText)}, ${escapeSql(cs.logoUrl)}, ${escapeSql(cs.phone)}, ${escapeSql(cs.whatsappNumber)}, ${escapeSql(cs.email)}, ${escapeSql(cs.websiteUrl)}, ${escapeSql(cs.officeAddress)}, ${cs.isDemoContact ? 1 : 0}, ${escapeSql(cs.defaultCurrency)}, ${escapeSql(cs.currencySymbol)}, ${escapeSql(cs.supportedCurrencies)}, ${escapeSql(cs.exchangeRateProvider || 'open-er-api')}, ${escapeSql(cs.enabledTransactionTypes)}, ${escapeSql(cs.measurementUnit)}, ${escapeSql(cs.timezone)}, ${escapeSql(cs.language)}, ${escapeSql(cs.socialLinks)}, ${escapeSql(cs.primaryColor)}, ${escapeSql(cs.secondaryColor)}, ${escapeSql(cs.accentGold)});\n\n`;

  // 2. Exchange Rates
  if (data.exchangeRates) {
    const er = data.exchangeRates;
    sql += `INSERT INTO \`exchange_rates\` (\`id\`, \`base_currency\`, \`rates\`, \`provider\`, \`status\`, \`last_updated\`) VALUES ('fx-cache', ${escapeSql(er.baseCurrency)}, ${escapeSql(er.rates)}, ${escapeSql(er.provider)}, ${escapeSql(er.status)}, ${escapeSql(toMysqlDate(er.lastUpdated))});\n\n`;
  }

  // 3. Roles
  for (const r of data.roles || []) {
    sql += `INSERT INTO \`roles\` (\`id\`, \`name\`, \`description\`, \`is_system\`, \`is_active\`, \`data_scope\`, \`dashboard_access\`, \`assigned_pages\`, \`permissions\`) VALUES (${escapeSql(r.id)}, ${escapeSql(r.name)}, ${escapeSql(r.description)}, ${r.isSystem ? 1 : 0}, ${r.isActive !== false ? 1 : 0}, ${escapeSql(r.dataScope || 'assigned')}, ${escapeSql(r.dashboardAccess || 'employee')}, ${escapeSql(r.assignedPages || [])}, ${escapeSql(r.permissions)});\n`;
  }
  sql += '\n';

  // 4. Users
  for (const u of data.users || []) {
    sql += `INSERT INTO \`users\` (\`id\`, \`name\`, \`email\`, \`phone\`, \`whatsapp_number\`, \`role\`, \`custom_role_id\`, \`password_hash\`, \`is_active\`, \`department\`, \`designation\`, \`preferred_currency\`, \`preferred_language\`, \`preferred_unit\`, \`saved_property_ids\`) VALUES (${escapeSql(u.id)}, ${escapeSql(u.name)}, ${escapeSql(u.email)}, ${escapeSql(u.phone)}, ${escapeSql(u.whatsappNumber)}, ${escapeSql(u.role)}, ${escapeSql(u.customRoleId)}, ${escapeSql(u.passwordHash)}, ${u.isActive ? 1 : 0}, ${escapeSql(u.department)}, ${escapeSql(u.designation)}, ${escapeSql(u.preferredCurrency || 'USD')}, ${escapeSql(u.preferredLanguage || 'en')}, ${escapeSql(u.preferredUnit || 'sqm')}, ${escapeSql(u.savedPropertyIds || [])});\n`;
  }
  sql += '\n';

  // 5. Properties
  for (const p of data.properties || []) {
    sql += `INSERT INTO \`properties\` (\`id\`, \`ref_number\`, \`title\`, \`slug\`, \`listing_type\`, \`category\`, \`transaction_type\`, \`price\`, \`original_price\`, \`original_currency\`, \`currency\`, \`country\`, \`region\`, \`city\`, \`address\`, \`hide_exact_address\`, \`property_size\`, \`land_size\`, \`size_unit\`, \`bedrooms\`, \`bathrooms\`, \`parking_spaces\`, \`year_built\`, \`property_condition\`, \`availability_status\`, \`status\`, \`description\`, \`images\`, \`features\`, \`specifications\`, \`floor_plans\`, \`documents\`) VALUES (${escapeSql(p.id)}, ${escapeSql(p.refNumber)}, ${escapeSql(p.title)}, ${escapeSql(p.slug)}, ${escapeSql(p.listingType)}, ${escapeSql(p.category || 'residential')}, ${escapeSql(p.transactionType || 'sale')}, ${p.price}, ${p.originalPrice ?? p.price}, ${escapeSql(p.originalCurrency || p.currency)}, ${escapeSql(p.currency)}, ${escapeSql(p.country)}, ${escapeSql(p.region)}, ${escapeSql(p.city)}, ${escapeSql(p.address)}, ${p.hideExactAddress ? 1 : 0}, ${p.propertySize}, ${p.landSize ?? 'NULL'}, ${escapeSql(p.sizeUnit)}, ${p.bedrooms}, ${p.bathrooms}, ${p.parkingSpaces}, ${p.yearBuilt ?? 'NULL'}, ${escapeSql(p.condition)}, ${escapeSql(p.availabilityStatus || 'available')}, ${escapeSql(p.status)}, ${escapeSql(p.description)}, ${escapeSql(p.images)}, ${escapeSql(p.features)}, ${escapeSql(p.specifications || {})}, ${escapeSql(p.floorPlans || [])}, ${escapeSql(p.documents || [])});\n`;
  }
  sql += '\n';

  // 6. Inquiries & Appointments
  for (const lead of data.inquiries || []) {
    sql += `INSERT INTO \`inquiries\` (\`id\`, \`name\`, \`email\`, \`phone\`, \`preferred_contact\`, \`property_id\`, \`property_title\`, \`client_user_id\`, \`type\`, \`status\`, \`priority\`, \`source\`, \`assigned_to_user_id\`, \`assigned_to_name\`, \`notes\`, \`interactions\`, \`consent_given\`, \`message\`) VALUES (${escapeSql(lead.id)}, ${escapeSql(lead.name)}, ${escapeSql(lead.email)}, ${escapeSql(lead.phone)}, ${escapeSql(lead.preferredContact)}, ${escapeSql(lead.propertyId)}, ${escapeSql(lead.propertyTitle)}, ${escapeSql(lead.clientUserId)}, ${escapeSql(lead.type)}, ${escapeSql(lead.status)}, ${escapeSql(lead.priority || 'medium')}, ${escapeSql(lead.source)}, ${escapeSql(lead.assignedToUserId)}, ${escapeSql(lead.assignedToName)}, ${escapeSql(lead.notes)}, ${escapeSql(lead.interactions)}, ${lead.consentGiven ? 1 : 0}, ${escapeSql(lead.message)});\n`;
  }
  sql += '\n';

  for (const apt of data.appointments || []) {
    sql += `INSERT INTO \`viewing_appointments\` (\`id\`, \`property_id\`, \`property_title\`, \`client_user_id\`, \`client_name\`, \`client_email\`, \`client_phone\`, \`agent_user_id\`, \`agent_name\`, \`scheduled_date\`, \`scheduled_time\`, \`meeting_type\`, \`status\`, \`notes\`) VALUES (${escapeSql(apt.id)}, ${escapeSql(apt.propertyId)}, ${escapeSql(apt.propertyTitle)}, ${escapeSql(apt.clientUserId)}, ${escapeSql(apt.clientName)}, ${escapeSql(apt.clientEmail)}, ${escapeSql(apt.clientPhone)}, ${escapeSql(apt.agentUserId)}, ${escapeSql(apt.agentName)}, ${escapeSql(apt.scheduledDate)}, ${escapeSql(apt.scheduledTime)}, ${escapeSql(apt.meetingType)}, ${escapeSql(apt.status)}, ${escapeSql(apt.notes)});\n`;
  }
  sql += '\n';

  // 7. HRM Employees
  for (const emp of data.hrmEmployees || []) {
    sql += `INSERT INTO \`hrm_employees\` (\`id\`, \`user_id\`, \`role_name\`, \`full_name\`, \`email\`, \`phone\`, \`department\`, \`designation\`, \`employment_type\`, \`employment_status\`, \`join_date\`, \`salary\`, \`onboarding_tasks\`, \`leave_balance\`, \`documents\`, \`notes\`) VALUES (${escapeSql(emp.id)}, ${escapeSql(emp.userId)}, ${escapeSql(emp.roleName)}, ${escapeSql(emp.fullName)}, ${escapeSql(emp.email)}, ${escapeSql(emp.phone)}, ${escapeSql(emp.department)}, ${escapeSql(emp.designation)}, ${escapeSql(emp.employmentType)}, ${escapeSql(emp.employmentStatus)}, ${escapeSql(emp.joinDate)}, ${escapeSql(emp.salary)}, ${escapeSql(emp.onboardingTasks)}, ${escapeSql(emp.leaveBalance)}, ${escapeSql(emp.documents)}, ${escapeSql(emp.notes)});\n`;
  }
  sql += '\n';

  // 8. Finance Deals & Expenses
  for (const d of data.financeDeals || []) {
    sql += `INSERT INTO \`finance_deals\` (\`id\`, \`property_id\`, \`property_title\`, \`deal_type\`, \`client_name\`, \`agent_user_id\`, \`agent_name\`, \`currency\`, \`transaction_value\`, \`commission_percentage\`, \`company_revenue\`, \`agent_commission_rate\`, \`agent_commission_amount\`, \`paid_amount\`, \`outstanding_amount\`, \`payment_status\`, \`payments\`, \`recorded_date\`, \`month\`, \`status\`, \`notes\`) VALUES (${escapeSql(d.id)}, ${escapeSql(d.propertyId)}, ${escapeSql(d.propertyTitle)}, ${escapeSql(d.dealType)}, ${escapeSql(d.clientName)}, ${escapeSql(d.agentUserId)}, ${escapeSql(d.agentName)}, ${escapeSql(d.currency || 'USD')}, ${d.transactionValue}, ${d.commissionPercentage}, ${d.companyRevenue}, ${d.agentCommissionRate ?? 'NULL'}, ${d.agentCommissionAmount ?? 'NULL'}, ${d.paidAmount ?? 0}, ${d.outstandingAmount ?? 0}, ${escapeSql(d.paymentStatus || 'unpaid')}, ${escapeSql(d.payments || [])}, ${escapeSql(d.recordedDate)}, ${escapeSql(d.month)}, ${escapeSql(d.status)}, ${escapeSql(d.notes)});\n`;
  }
  for (const ex of data.financeExpenses || []) {
    sql += `INSERT INTO \`finance_expenses\` (\`id\`, \`title\`, \`category\`, \`amount\`, \`currency\`, \`expense_date\`, \`month\`, \`recorded_by_name\`, \`notes\`) VALUES (${escapeSql(ex.id)}, ${escapeSql(ex.title)}, ${escapeSql(ex.category)}, ${ex.amount}, ${escapeSql(ex.currency)}, ${escapeSql(ex.date)}, ${escapeSql(ex.month)}, ${escapeSql(ex.recordedByName)}, ${escapeSql(ex.notes)});\n`;
  }
  sql += '\n';

  // 9. Customizer, Dynamic Pages, Blog & Translations
  if (data.customizerSettings) {
    sql += `INSERT INTO \`customizer_settings\` (\`id\`, \`settings_json\`) VALUES ('main', ${escapeSql(data.customizerSettings)});\n\n`;
  }

  for (const pg of data.dynamicPages || []) {
    sql += `INSERT INTO \`dynamic_pages\` (\`id\`, \`title\`, \`slug\`, \`status\`, \`visibility\`, \`show_in_nav\`, \`nav_order\`, \`show_header\`, \`show_footer\`, \`layout\`, \`seo_title\`, \`seo_description\`, \`featured_image\`, \`is_default\`, \`system_route\`, \`sections\`) VALUES (${escapeSql(pg.id)}, ${escapeSql(pg.title)}, ${escapeSql(pg.slug)}, ${escapeSql(pg.status)}, ${escapeSql(pg.visibility)}, ${pg.showInNav ? 1 : 0}, ${pg.navOrder}, ${pg.showHeader ? 1 : 0}, ${pg.showFooter ? 1 : 0}, ${escapeSql(pg.layout)}, ${escapeSql(pg.seoTitle)}, ${escapeSql(pg.seoDescription)}, ${escapeSql(pg.featuredImage)}, ${pg.isDefault ? 1 : 0}, ${escapeSql(pg.systemRoute)}, ${escapeSql(pg.sections)});\n`;
  }
  sql += '\n';

  for (const bp of data.blogPosts || []) {
    sql += `INSERT INTO \`blog_posts\` (\`id\`, \`title\`, \`slug\`, \`excerpt\`, \`content\`, \`cover_image\`, \`category\`, \`tags\`, \`author_id\`, \`author_name\`, \`status\`, \`published_at\`) VALUES (${escapeSql(bp.id)}, ${escapeSql(bp.title)}, ${escapeSql(bp.slug)}, ${escapeSql(bp.excerpt)}, ${escapeSql(bp.content)}, ${escapeSql(bp.coverImage)}, ${escapeSql(bp.category)}, ${escapeSql(bp.tags)}, ${escapeSql(bp.authorId)}, ${escapeSql(bp.authorName)}, ${escapeSql(bp.status)}, ${escapeSql(toMysqlDate(bp.publishedAt))});\n`;
  }
  sql += '\n';

  for (const tr of data.translations || []) {
    sql += `INSERT INTO \`translations\` (\`code\`, \`name\`, \`native_name\`, \`rtl\`, \`entries\`) VALUES (${escapeSql(tr.code)}, ${escapeSql(tr.name)}, ${escapeSql(tr.nativeName)}, ${tr.rtl ? 1 : 0}, ${escapeSql(tr.entries)});\n`;
  }
  sql += '\n';

  fs.writeFileSync(outFile, sql, 'utf-8');
  console.log(`[Export] Generated MySQL seed file at: ${outFile}`);
}

exportToMysql();
