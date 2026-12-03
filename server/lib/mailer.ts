import nodemailer from 'nodemailer';
import { db } from '../db.ts';

export interface SmtpResolvedConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  fromName: string;
  fromEmail: string;
}

function sanitizeHeaderValue(value: string): string {
  return String(value || '').replace(/[\r\n]+/g, ' ').trim();
}

export function resolveSmtpConfig(): SmtpResolvedConfig | null {
  const cs = db.get().companySettings;
  const smtp = cs.smtpSettings;

  const host = sanitizeHeaderValue(smtp?.host || process.env.SMTP_HOST || '');
  const portRaw = Number(smtp?.port ?? process.env.SMTP_PORT ?? 587);
  const port = Number.isFinite(portRaw) && portRaw > 0 ? portRaw : 587;
  const secure =
    smtp?.host
      ? !!smtp.secure || port === 465
      : process.env.SMTP_SECURE === 'true' || port === 465;
  const user = sanitizeHeaderValue(smtp?.user || process.env.SMTP_USER || '');
  const password = String(smtp?.password || process.env.SMTP_PASSWORD || '');
  const fromName = sanitizeHeaderValue(
    smtp?.fromName || process.env.SMTP_FROM_NAME || cs.companyName || 'Global Real Estate Advisory'
  );
  const fromEmail = sanitizeHeaderValue(
    smtp?.fromEmail || process.env.SMTP_FROM_EMAIL || user || cs.email || 'noreply@example.com'
  );

  if (!host || !user || !password) {
    return null;
  }

  return {
    host,
    port,
    secure,
    user,
    password,
    fromName,
    fromEmail
  };
}

export function isSmtpConfigured(): boolean {
  return resolveSmtpConfig() !== null;
}

export async function sendSmtpEmail(options: {
  to: string;
  subject: string;
  text: string;
  html: string;
  purpose: string;
}): Promise<{ status: 'sent' | 'failed' | 'not_configured'; errorMessage?: string }> {
  const recipient = sanitizeHeaderValue(options.to).toLowerCase();
  const subject = sanitizeHeaderValue(options.subject);
  const config = resolveSmtpConfig();

  if (!config) {
    const errorMessage = 'Email SMTP gateway is not configured in Admin Settings or server environment.';
    db.update(d => {
      d.notificationLogs.unshift({
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        recipient,
        channel: 'email',
        purpose: options.purpose,
        status: 'not_configured',
        message: subject,
        timestamp: new Date().toISOString(),
        errorMessage
      });
    });
    return { status: 'not_configured', errorMessage };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: {
        user: config.user,
        pass: config.password
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000
    });

    await transporter.sendMail({
      from: `"${config.fromName.replace(/"/g, '')}" <${config.fromEmail}>`,
      to: recipient,
      subject,
      text: options.text,
      html: options.html
    });

    db.update(d => {
      d.notificationLogs.unshift({
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        recipient,
        channel: 'email',
        purpose: options.purpose,
        status: 'sent',
        message: subject,
        timestamp: new Date().toISOString()
      });
    });

    return { status: 'sent' };
  } catch (err: any) {
    const errorMessage = err?.message || 'SMTP delivery failed.';
    db.update(d => {
      d.notificationLogs.unshift({
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        recipient,
        channel: 'email',
        purpose: options.purpose,
        status: 'failed',
        message: subject,
        timestamp: new Date().toISOString(),
        errorMessage
      });
    });
    return { status: 'failed', errorMessage };
  }
}
