import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, RefreshCw, Check } from 'lucide-react';
import { useCompany } from '../context/CompanyContext.tsx';

interface CurrencySwitcherProps {
  variant?: 'dark' | 'adaptive';
  compact?: boolean;
  align?: 'left' | 'right';
}

export const CurrencySwitcher: React.FC<CurrencySwitcherProps> = ({
  variant = 'adaptive',
  compact = false,
  align = 'right'
}) => {
  const {
    currencies,
    selectedCurrency,
    setSelectedCurrency,
    exchangeInfo,
    refreshExchangeRates,
    t
  } = useCompany();

  const [open, setOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const activeCurrency = currencies.find(c => c.code === selectedCurrency) || currencies[0];
  const baseCode = (exchangeInfo.baseCurrency || 'USD').toUpperCase();

  const lastUpdatedLabel = (() => {
    if (!exchangeInfo.lastUpdated) return 'Live';
    const d = new Date(exchangeInfo.lastUpdated);
    return isNaN(d.getTime()) ? 'Live' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  })();

  const statusLabel =
    exchangeInfo.status === 'live'
      ? 'Live FX'
      : exchangeInfo.status === 'manual'
        ? 'Manual FX'
        : 'Cached FX';

  const handleRefresh = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setRefreshing(true);
    try {
      await refreshExchangeRates();
    } finally {
      setRefreshing(false);
    }
  };

  const buttonClasses =
    variant === 'dark'
      ? 'h-9 px-2.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-stone-200 border border-stone-800 hover:border-amber-500/40'
      : 'h-8 px-2.5 rounded-lg bg-stone-100 hover:bg-stone-200 dark:bg-stone-900 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 border border-stone-200 dark:border-stone-800 hover:border-amber-500/50';

  const symbolClasses =
    variant === 'dark' ? 'text-amber-400' : 'text-amber-600 dark:text-amber-400';

  return (
    <div className="relative shrink-0" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        aria-label={t('common.currency', 'Display Currency')}
        aria-expanded={open}
        title={t('common.currency', 'Switch App Currency')}
        className={`${buttonClasses} text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums`}
      >
        <span className={symbolClasses}>{activeCurrency?.symbol?.trim() || '$'}</span>
        <span>{selectedCurrency}</span>
        {!compact && <ChevronDown className="w-3 h-3 opacity-70" />}
      </button>

      {open && (
        <div
          className={`absolute ${
            align === 'left' ? 'left-0' : 'right-0'
          } top-full mt-2 w-72 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl shadow-2xl py-2 z-50 animate-menu-dropdown text-stone-900 dark:text-stone-100`}
        >
          <div className="px-3.5 py-2 border-b border-stone-100 dark:border-stone-800 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                {t('common.currency', 'App Display Currency')}
              </p>
              <p className="text-[10px] text-stone-400 tabular-nums">
                {statusLabel} ({baseCode} base) · {lastUpdatedLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              className="p-1.5 rounded-md hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-500 hover:text-amber-600 dark:hover:text-amber-400 cursor-pointer"
              title="Refresh live exchange rates"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="max-h-64 overflow-y-auto py-1">
            {currencies.map(cur => {
              const isSelected = selectedCurrency === cur.code;
              const rate = cur.code === baseCode ? 1 : (exchangeInfo.rates?.[cur.code] ?? 1);
              return (
                <button
                  key={cur.code}
                  type="button"
                  onClick={() => {
                    setSelectedCurrency(cur.code);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2 text-xs flex items-center justify-between gap-2 hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-amber-50 dark:bg-amber-950/40 font-bold text-amber-700 dark:text-amber-300'
                      : ''
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-9 font-mono font-semibold text-stone-500 dark:text-stone-400 shrink-0">
                      {cur.code}
                    </span>
                    <span className="truncate">{cur.name}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0 font-mono text-[11px] text-stone-400 tabular-nums">
                    <span>
                      {cur.code !== baseCode ? `×${rate < 10 ? rate.toFixed(2) : Math.round(rate)}` : cur.symbol.trim()}
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
