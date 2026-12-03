import { Router, Request, Response } from 'express';
import { db, DEFAULT_CURRENCIES, DEFAULT_EXCHANGE_RATES } from '../db.ts';
import { authenticateToken, requirePermission, AuthenticatedRequest } from '../auth.ts';

const router = Router();
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour cache

async function fetchLiveExchangeRates(baseCurrency: string): Promise<{
  baseCurrency: string;
  rates: Record<string, number>;
  lastUpdated: string;
  provider: string;
  status: 'live' | 'cached_fallback' | 'manual';
  errorMessage?: string;
}> {
  const data = db.get();
  const cached = data.exchangeRates || DEFAULT_EXCHANGE_RATES;
  const provider = data.companySettings.exchangeRateProvider || 'open-er-api';

  if (provider === 'manual') {
    return {
      baseCurrency: cached.baseCurrency || baseCurrency.toUpperCase(),
      rates: cached.rates,
      lastUpdated: cached.lastUpdated,
      provider: 'manual',
      status: 'manual'
    };
  }

  const lastTime = cached.lastUpdated ? new Date(cached.lastUpdated).getTime() : 0;
  const isFresh =
    cached.status === 'live' &&
    cached.baseCurrency === baseCurrency &&
    Date.now() - lastTime < CACHE_TTL_MS &&
    Object.keys(cached.rates || {}).length > 3;

  if (isFresh) {
    return cached;
  }

  try {
    const cleanBase = encodeURIComponent(baseCurrency.toUpperCase());
    const apiRoot = (process.env.EXCHANGE_RATE_API_URL || 'https://open.er-api.com/v6/latest').replace(/\/$/, '');
    const response = await fetch(`${apiRoot}/${cleanBase}`, {
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      throw new Error(`Exchange rate provider returned HTTP ${response.status}`);
    }

    const json = (await response.json()) as {
      result?: string;
      rates?: Record<string, number>;
      time_last_update_utc?: string;
    };

    if (json.result !== 'success' || !json.rates) {
      throw new Error('Exchange rate API payload missing valid rates');
    }

    const updatedCache = {
      baseCurrency: baseCurrency.toUpperCase(),
      rates: { ...DEFAULT_EXCHANGE_RATES.rates, ...json.rates, [baseCurrency.toUpperCase()]: 1 },
      lastUpdated: new Date().toISOString(),
      provider: 'open-er-api',
      status: 'live' as const
    };

    db.update(d => {
      d.exchangeRates = updatedCache;
    });

    return updatedCache;
  } catch (err: any) {
    const errMsg = err?.message || 'Unable to reach live exchange rate provider';
    db.logError('currency.fetchLiveExchangeRates', errMsg);
    const fallback = {
      ...cached,
      status: 'cached_fallback' as const,
      errorMessage: errMsg
    };
    db.update(d => {
      d.exchangeRates = fallback;
    });
    return fallback;
  }
}

// 1. PUBLIC: Get current exchange rates and enabled currencies
router.get('/rates', async (req: Request, res: Response): Promise<void> => {
  const data = db.get();
  const baseCurrency = data.companySettings.defaultCurrency || 'USD';
  const forceRefresh = req.query.refresh === 'true';

  if (forceRefresh) {
    db.update(d => {
      if (d.exchangeRates) d.exchangeRates.lastUpdated = '1970-01-01T00:00:00.000Z';
    });
  }

  const rateData = await fetchLiveExchangeRates(baseCurrency);
  const currencies = data.companySettings.supportedCurrencies?.length
    ? data.companySettings.supportedCurrencies
    : DEFAULT_CURRENCIES;

  res.json({
    baseCurrency: rateData.baseCurrency,
    rates: rateData.rates,
    lastUpdated: rateData.lastUpdated,
    provider: rateData.provider,
    status: rateData.status,
    errorMessage: rateData.errorMessage,
    currencies: currencies.filter(c => c.enabled),
    allCurrencies: currencies
  });
});

// 2. ADMIN: Update currency config (base currency, supported currencies, provider, manual rates)
router.put('/config', authenticateToken, requirePermission('settings', 'update'), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const {
    defaultCurrency,
    currencySymbol,
    supportedCurrencies,
    exchangeRateProvider,
    manualRates
  } = req.body;

  db.update(d => {
    if (defaultCurrency) {
      d.companySettings.defaultCurrency = defaultCurrency.toUpperCase();
    }
    if (currencySymbol) {
      d.companySettings.currencySymbol = currencySymbol;
    }
    if (Array.isArray(supportedCurrencies)) {
      d.companySettings.supportedCurrencies = supportedCurrencies;
    }
    if (exchangeRateProvider) {
      d.companySettings.exchangeRateProvider = exchangeRateProvider;
    }
    if (manualRates && typeof manualRates === 'object') {
      d.exchangeRates = {
        baseCurrency: d.companySettings.defaultCurrency || 'USD',
        rates: { ...d.exchangeRates.rates, ...manualRates },
        lastUpdated: new Date().toISOString(),
        provider: d.companySettings.exchangeRateProvider || 'manual',
        status: d.companySettings.exchangeRateProvider === 'manual' ? 'manual' : d.exchangeRates.status
      };
    }
  });

  const refreshed = await fetchLiveExchangeRates(db.get().companySettings.defaultCurrency || 'USD');

  db.logAudit(
    req.user!.name,
    'UPDATE_CURRENCY_CONFIG',
    'settings',
    `Updated base currency to ${db.get().companySettings.defaultCurrency} (${db.get().companySettings.exchangeRateProvider})`,
    req.user!.id
  );

  res.json({
    success: true,
    message: 'Currency & exchange rate settings updated.',
    exchangeRates: refreshed,
    companySettings: db.get().companySettings
  });
});

export default router;
