import { Router, Response } from 'express';
import { db, DEFAULT_EXPENSE_CATEGORIES } from '../db.ts';
import { authenticateToken, requirePermission, getUserDataScope, sanitizePlainText, AuthenticatedRequest } from '../auth.ts';
import type { FinanceDeal, FinanceExpense, FinancePaymentRecord, ExpenseCategoryDef } from '../../src/types/index.ts';

const router = Router();

// Convert an original transaction-currency amount into company base currency ONLY for reporting rollups
// Individual deals/expenses strictly retain their original transaction currency!
function normalizeToBase(amount: number, txCurrency: string): number {
  const data = db.get();
  const base = data.companySettings.defaultCurrency || 'USD';
  const rates = data.exchangeRates?.rates || { USD: 1 };
  const fromRate = rates[(txCurrency || base).toUpperCase()] || 1;
  const baseRate = rates[base.toUpperCase()] || 1;
  return amount * (baseRate / fromRate);
}

// 1. Finance Summary & Multi-Currency Metrics
router.get('/summary', authenticateToken, requirePermission('finance', 'read'), (req: AuthenticatedRequest, res: Response): void => {
  const { month, year } = req.query;
  const user = req.user!;
  const scope = getUserDataScope(user);
  const data = db.get();
  const baseCurrency = data.companySettings.defaultCurrency || 'USD';

  let deals = [...data.financeDeals];
  let expenses = [...data.financeExpenses];

  if (scope === 'assigned' || scope === 'own') {
    deals = deals.filter(d => d.agentUserId === user.id);
    expenses = [];
  }

  if (month && month !== 'all') {
    deals = deals.filter(d => d.month === month);
    expenses = expenses.filter(e => e.month === month);
  } else if (year) {
    deals = deals.filter(d => d.month.startsWith(String(year)));
    expenses = expenses.filter(e => e.month.startsWith(String(year)));
  }

  const completedDeals = deals.filter(d => d.status === 'completed');
  const inProgressDeals = deals.filter(d => d.status === 'in_progress');

  const totalTransactionValue = deals.reduce((sum, d) => sum + normalizeToBase(d.transactionValue, d.currency || baseCurrency), 0);
  const totalCompanyRevenue = completedDeals.reduce((sum, d) => sum + normalizeToBase(d.companyRevenue, d.currency || baseCurrency), 0);
  const totalAgentCommissions = deals.reduce((sum, d) => sum + normalizeToBase(d.agentCommissionAmount || 0, d.currency || baseCurrency), 0);
  const totalCollectedPayments = deals.reduce((sum, d) => sum + normalizeToBase(d.paidAmount || 0, d.currency || baseCurrency), 0);
  const totalOutstandingAmount = deals.reduce((sum, d) => sum + normalizeToBase(d.outstandingAmount || 0, d.currency || baseCurrency), 0);
  const projectedRevenueInProgress = inProgressDeals.reduce((sum, d) => sum + normalizeToBase(d.companyRevenue, d.currency || baseCurrency), 0);
  const totalExpenses = expenses.reduce((sum, e) => sum + normalizeToBase(e.amount, e.currency || baseCurrency), 0);
  const netProfit = totalCompanyRevenue - totalExpenses;

  // Group native totals by original transaction currency (preserves true multi-currency accounting accuracy)
  const totalsByOriginalCurrency: Record<string, { currency: string; transactionValue: number; companyRevenue: number; paidAmount: number; outstandingAmount: number; dealsCount: number }> = {};
  deals.forEach(d => {
    const cur = (d.currency || 'USD').toUpperCase();
    if (!totalsByOriginalCurrency[cur]) {
      totalsByOriginalCurrency[cur] = { currency: cur, transactionValue: 0, companyRevenue: 0, paidAmount: 0, outstandingAmount: 0, dealsCount: 0 };
    }
    totalsByOriginalCurrency[cur].transactionValue += d.transactionValue;
    totalsByOriginalCurrency[cur].companyRevenue += d.companyRevenue;
    totalsByOriginalCurrency[cur].paidAmount += d.paidAmount || 0;
    totalsByOriginalCurrency[cur].outstandingAmount += d.outstandingAmount || 0;
    totalsByOriginalCurrency[cur].dealsCount += 1;
  });

  const dealsByType = {
    sale: {
      count: deals.filter(d => d.dealType === 'sale').length,
      transactionValue: deals.filter(d => d.dealType === 'sale').reduce((sum, d) => sum + normalizeToBase(d.transactionValue, d.currency), 0),
      revenue: deals.filter(d => d.dealType === 'sale' && d.status === 'completed').reduce((sum, d) => sum + normalizeToBase(d.companyRevenue, d.currency), 0)
    },
    rental: {
      count: deals.filter(d => d.dealType === 'rental' || d.dealType === 'lease').length,
      transactionValue: deals.filter(d => d.dealType === 'rental' || d.dealType === 'lease').reduce((sum, d) => sum + normalizeToBase(d.transactionValue, d.currency), 0),
      revenue: deals.filter(d => (d.dealType === 'rental' || d.dealType === 'lease') && d.status === 'completed').reduce((sum, d) => sum + normalizeToBase(d.companyRevenue, d.currency), 0)
    },
    land: {
      count: deals.filter(d => d.dealType === 'land').length,
      transactionValue: deals.filter(d => d.dealType === 'land').reduce((sum, d) => sum + normalizeToBase(d.transactionValue, d.currency), 0),
      revenue: deals.filter(d => d.dealType === 'land' && d.status === 'completed').reduce((sum, d) => sum + normalizeToBase(d.companyRevenue, d.currency), 0)
    },
    commercial: {
      count: deals.filter(d => d.dealType === 'commercial').length,
      transactionValue: deals.filter(d => d.dealType === 'commercial').reduce((sum, d) => sum + normalizeToBase(d.transactionValue, d.currency), 0),
      revenue: deals.filter(d => d.dealType === 'commercial' && d.status === 'completed').reduce((sum, d) => sum + normalizeToBase(d.companyRevenue, d.currency), 0)
    }
  };

  const monthlyMap: Record<string, { month: string; transactionValue: number; companyRevenue: number; expenses: number; dealsCount: number }> = {};
  deals.forEach(d => {
    if (!monthlyMap[d.month]) {
      monthlyMap[d.month] = { month: d.month, transactionValue: 0, companyRevenue: 0, expenses: 0, dealsCount: 0 };
    }
    monthlyMap[d.month].transactionValue += normalizeToBase(d.transactionValue, d.currency);
    if (d.status === 'completed') {
      monthlyMap[d.month].companyRevenue += normalizeToBase(d.companyRevenue, d.currency);
    }
    monthlyMap[d.month].dealsCount += 1;
  });
  expenses.forEach(e => {
    if (!monthlyMap[e.month]) {
      monthlyMap[e.month] = { month: e.month, transactionValue: 0, companyRevenue: 0, expenses: 0, dealsCount: 0 };
    }
    monthlyMap[e.month].expenses += normalizeToBase(e.amount, e.currency);
  });

  const timeline = Object.values(monthlyMap).sort((a, b) => a.month.localeCompare(b.month));

  res.json({
    baseCurrency,
    metrics: {
      totalTransactionValue,
      totalCompanyRevenue,
      totalAgentCommissions,
      totalCollectedPayments,
      totalOutstandingAmount,
      projectedRevenueInProgress,
      totalExpenses,
      netProfit,
      completedDealsCount: completedDeals.length,
      inProgressDealsCount: inProgressDeals.length,
      totalDealsCount: deals.length
    },
    totalsByOriginalCurrency: Object.values(totalsByOriginalCurrency),
    dealsByType,
    deals,
    expenses,
    expenseCategories: data.companySettings.expenseCategories?.length
      ? data.companySettings.expenseCategories
      : DEFAULT_EXPENSE_CATEGORIES,
    timeline
  });
});

// 2. Record new deal (retains exact original transaction currency)
router.post('/deals', authenticateToken, requirePermission('finance', 'create'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const {
    propertyId,
    propertyTitle,
    dealType,
    clientName,
    agentUserId,
    currency,
    transactionValue,
    commissionPercentage,
    agentCommissionRate,
    paidAmount,
    status,
    recordedDate,
    notes
  } = req.body;

  if (!propertyTitle || !dealType || !clientName || !transactionValue || !commissionPercentage) {
    res.status(400).json({ error: 'Property title, deal type, client name, transaction value, and commission percentage are required.' });
    return;
  }

  const tVal = Number(transactionValue);
  const commPct = Number(commissionPercentage);
  const compRev = Number(((tVal * commPct) / 100).toFixed(2));
  const agentSplitRate = agentCommissionRate !== undefined ? Number(agentCommissionRate) : 40;
  const agentCommAmt = Number(((compRev * agentSplitRate) / 100).toFixed(2));
  const initialPaid = paidAmount !== undefined ? Number(paidAmount) : (status === 'completed' ? compRev : 0);
  const outstanding = Math.max(0, Number((compRev - initialPaid).toFixed(2)));
  const dealDate = recordedDate || new Date().toISOString().split('T')[0];
  const month = dealDate.substring(0, 7);

  const data = db.get();
  const agent = data.users.find(u => u.id === agentUserId) || user;
  const txCurrency = (currency || data.companySettings.defaultCurrency || 'USD').toUpperCase();

  const deal: FinanceDeal = {
    id: `deal-${Date.now()}`,
    propertyId: propertyId || `prop-ext-${Date.now()}`,
    propertyTitle: sanitizePlainText(propertyTitle, 200),
    dealType,
    clientName: sanitizePlainText(clientName, 140),
    agentUserId: agent.id,
    agentName: agent.name,
    currency: txCurrency,
    transactionValue: tVal,
    commissionPercentage: commPct,
    companyRevenue: compRev,
    agentCommissionRate: agentSplitRate,
    agentCommissionAmount: agentCommAmt,
    paidAmount: initialPaid,
    outstandingAmount: outstanding,
    paymentStatus: outstanding <= 0 ? 'paid' : initialPaid > 0 ? 'partial' : 'unpaid',
    payments: initialPaid > 0
      ? [{ id: `pay-${Date.now()}`, amount: initialPaid, currency: txCurrency, paidAt: dealDate, method: 'escrow', reference: 'INITIAL' }]
      : [],
    recordedDate: dealDate,
    month,
    status: status || 'completed',
    notes: notes ? sanitizePlainText(notes, 1000) : ''
  };

  db.update(d => {
    d.financeDeals.unshift(deal);
  });

  db.logAudit(user.name, 'RECORD_FINANCE_DEAL', 'finance', `Recorded ${deal.dealType} deal in ${txCurrency} for ${deal.propertyTitle}`, user.id);

  res.status(201).json({
    success: true,
    message: 'Deal recorded in finance registry with original transaction currency preserved.',
    deal
  });
});

// 3. Record payment towards an existing deal (updates paidAmount & outstandingAmount in original currency)
router.post('/deals/:id/payments', authenticateToken, requirePermission('finance', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { amount, method, reference, notes, paidAt } = req.body;
  const user = req.user!;
  const numAmt = Number(amount);

  if (!numAmt || numAmt <= 0) {
    res.status(400).json({ error: 'A positive payment amount is required.' });
    return;
  }

  let updatedDeal: FinanceDeal | undefined;
  db.update(d => {
    const deal = d.financeDeals.find(dl => dl.id === req.params.id);
    if (!deal) return;

    const payment: FinancePaymentRecord = {
      id: `pay-${Date.now()}`,
      amount: numAmt,
      currency: deal.currency || 'USD',
      paidAt: paidAt || new Date().toISOString().split('T')[0],
      method: method || 'wire_transfer',
      reference: reference ? sanitizePlainText(reference, 100) : undefined,
      notes: notes ? sanitizePlainText(notes, 300) : undefined
    };

    if (!Array.isArray(deal.payments)) deal.payments = [];
    deal.payments.push(payment);
    deal.paidAmount = Number(((deal.paidAmount || 0) + numAmt).toFixed(2));
    deal.outstandingAmount = Math.max(0, Number((deal.companyRevenue - deal.paidAmount).toFixed(2)));
    deal.paymentStatus = deal.outstandingAmount <= 0 ? 'paid' : 'partial';
    if (deal.outstandingAmount <= 0 && deal.status === 'in_progress') {
      deal.status = 'completed';
    }
    updatedDeal = deal;
  });

  if (!updatedDeal) {
    res.status(404).json({ error: 'Deal not found' });
    return;
  }

  db.logAudit(user.name, 'RECORD_DEAL_PAYMENT', 'finance', `Recorded payment of ${numAmt} ${updatedDeal.currency} for ${updatedDeal.propertyTitle}`, user.id);

  res.status(201).json({ success: true, deal: updatedDeal });
});

// 4. Record business expense
router.post('/expenses', authenticateToken, requirePermission('finance', 'create'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { title, category, amount, currency, date, notes } = req.body;

  if (!title || !category || !amount) {
    res.status(400).json({ error: 'Title, category, and amount are required.' });
    return;
  }

  const expenseDate = date || new Date().toISOString().split('T')[0];
  const month = expenseDate.substring(0, 7);

  const expense: FinanceExpense = {
    id: `exp-${Date.now()}`,
    title: sanitizePlainText(title, 200),
    category,
    amount: Number(amount),
    currency: (currency || db.get().companySettings.defaultCurrency || 'USD').toUpperCase(),
    date: expenseDate,
    month,
    recordedByName: user.name,
    notes: notes ? sanitizePlainText(notes, 500) : ''
  };

  db.update(d => {
    d.financeExpenses.unshift(expense);
  });

  db.logAudit(user.name, 'RECORD_EXPENSE', 'finance', `Recorded expense: ${expense.title} (${expense.currency} ${expense.amount})`, user.id);

  res.status(201).json({
    success: true,
    message: 'Expense recorded successfully.',
    expense
  });
});

// 4b. Update business expense record
router.put('/expenses/:id', authenticateToken, requirePermission('finance', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const { title, category, amount, currency, date, notes } = req.body;
  const user = req.user!;
  let updated: FinanceExpense | undefined;

  db.update(d => {
    const exp = d.financeExpenses.find(e => e.id === id);
    if (!exp) return;

    if (title !== undefined) exp.title = sanitizePlainText(title, 200);
    if (category !== undefined) exp.category = sanitizePlainText(category, 64);
    if (amount !== undefined) exp.amount = Math.max(0, Number(amount) || 0);
    if (currency !== undefined) exp.currency = String(currency).trim().toUpperCase().slice(0, 6);
    if (date !== undefined && date) {
      exp.date = String(date);
      exp.month = String(date).substring(0, 7);
    }
    if (notes !== undefined) exp.notes = sanitizePlainText(notes, 500);
    updated = exp;
  });

  if (!updated) {
    res.status(404).json({ error: 'Expense record not found' });
    return;
  }

  db.logAudit(user.name, 'UPDATE_FINANCE_EXPENSE', 'finance', `Updated expense ${updated.title}`, user.id);
  res.json({ success: true, message: 'Expense updated successfully.', expense: updated });
});

// 4c. Delete business expense record
router.delete('/expenses/:id', authenticateToken, requirePermission('finance', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const user = req.user!;
  let removedTitle = '';

  db.update(d => {
    const idx = d.financeExpenses.findIndex(e => e.id === id);
    if (idx !== -1) {
      removedTitle = d.financeExpenses[idx].title;
      d.financeExpenses.splice(idx, 1);
    }
  });

  if (!removedTitle) {
    res.status(404).json({ error: 'Expense record not found' });
    return;
  }

  db.logAudit(user.name, 'DELETE_FINANCE_EXPENSE', 'finance', `Deleted expense ${removedTitle}`, user.id);
  res.json({ success: true, message: `Expense '${removedTitle}' deleted.` });
});

// 4d. Expense Categories CRUD (editable, addable, removable, changeable)
router.post('/expense-categories', authenticateToken, requirePermission('finance', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { label, color, id: requestedId } = req.body;
  const user = req.user!;
  if (!label || !String(label).trim()) {
    res.status(400).json({ error: 'Category label is required.' });
    return;
  }

  const cleanLabel = sanitizePlainText(label, 60);
  const slugId = (requestedId ? String(requestedId) : cleanLabel)
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s-]+/g, '_')
    .slice(0, 40) || `cat_${Date.now()}`;
  const cleanColor = typeof color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(color.trim())
    ? color.trim()
    : '#d97706';

  let duplicate = false;
  let categories: ExpenseCategoryDef[] = [];

  db.update(d => {
    if (!Array.isArray(d.companySettings.expenseCategories) || d.companySettings.expenseCategories.length === 0) {
      d.companySettings.expenseCategories = [...DEFAULT_EXPENSE_CATEGORIES];
    }
    if (d.companySettings.expenseCategories.some(c => c.id === slugId)) {
      duplicate = true;
      return;
    }
    d.companySettings.expenseCategories.push({ id: slugId, label: cleanLabel, color: cleanColor });
    categories = d.companySettings.expenseCategories;
  });

  if (duplicate) {
    res.status(409).json({ error: 'An expense category with this identifier already exists.' });
    return;
  }

  db.logAudit(user.name, 'CREATE_EXPENSE_CATEGORY', 'finance', `Added expense category '${cleanLabel}'`, user.id);
  res.status(201).json({ success: true, categories, message: `Added expense category '${cleanLabel}'.` });
});

router.put('/expense-categories/:id', authenticateToken, requirePermission('finance', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const { label, color } = req.body;
  const user = req.user!;
  let found = false;
  let categories: ExpenseCategoryDef[] = [];

  db.update(d => {
    if (!Array.isArray(d.companySettings.expenseCategories) || d.companySettings.expenseCategories.length === 0) {
      d.companySettings.expenseCategories = [...DEFAULT_EXPENSE_CATEGORIES];
    }
    const target = d.companySettings.expenseCategories.find(c => c.id === id);
    if (!target) return;
    found = true;
    if (label && String(label).trim()) target.label = sanitizePlainText(label, 60);
    if (typeof color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(color.trim())) target.color = color.trim();
    categories = d.companySettings.expenseCategories;
  });

  if (!found) {
    res.status(404).json({ error: 'Expense category not found' });
    return;
  }

  db.logAudit(user.name, 'UPDATE_EXPENSE_CATEGORY', 'finance', `Updated expense category '${id}'`, user.id);
  res.json({ success: true, categories, message: 'Expense category updated.' });
});

router.delete('/expense-categories/:id', authenticateToken, requirePermission('finance', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const user = req.user!;
  let removedLabel = '';
  let categories: ExpenseCategoryDef[] = [];
  let tooFew = false;

  db.update(d => {
    if (!Array.isArray(d.companySettings.expenseCategories) || d.companySettings.expenseCategories.length === 0) {
      d.companySettings.expenseCategories = [...DEFAULT_EXPENSE_CATEGORIES];
    }
    if (d.companySettings.expenseCategories.length <= 1) {
      tooFew = true;
      return;
    }
    const idx = d.companySettings.expenseCategories.findIndex(c => c.id === id);
    if (idx === -1) return;
    removedLabel = d.companySettings.expenseCategories[idx].label;
    d.companySettings.expenseCategories.splice(idx, 1);
    const fallbackId = d.companySettings.expenseCategories.find(c => c.id === 'other')?.id || d.companySettings.expenseCategories[0].id;
    d.financeExpenses.forEach(exp => {
      if (exp.category === id) exp.category = fallbackId;
    });
    categories = d.companySettings.expenseCategories;
  });

  if (tooFew) {
    res.status(400).json({ error: 'At least one expense category must remain.' });
    return;
  }
  if (!removedLabel) {
    res.status(404).json({ error: 'Expense category not found' });
    return;
  }

  db.logAudit(user.name, 'DELETE_EXPENSE_CATEGORY', 'finance', `Removed expense category '${removedLabel}'`, user.id);
  res.json({ success: true, categories, message: `Removed expense category '${removedLabel}'.` });
});

// 5. Export finance report to CSV (preserving original transaction currencies)
router.get('/export/csv', authenticateToken, requirePermission('finance', 'export'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const scope = getUserDataScope(user);
  let deals = [...db.get().financeDeals];
  if (scope === 'assigned' || scope === 'own') {
    deals = deals.filter(d => d.agentUserId === user.id);
  }

  const header = 'Deal ID,Property,Category,Client,Agent,Transaction Currency,Gross Transaction Value,Commission %,Company Net Revenue,Agent Commission,Paid Amount,Outstanding Amount,Payment Status,Date,Month,Status\n';
  const rows = deals.map(d => {
    return [
      `"${d.id}"`,
      `"${d.propertyTitle.replace(/"/g, '""')}"`,
      `"${d.dealType}"`,
      `"${d.clientName.replace(/"/g, '""')}"`,
      `"${d.agentName.replace(/"/g, '""')}"`,
      `"${d.currency || 'USD'}"`,
      d.transactionValue,
      d.commissionPercentage,
      d.companyRevenue,
      d.agentCommissionAmount || 0,
      d.paidAmount || 0,
      d.outstandingAmount || 0,
      `"${d.paymentStatus || 'paid'}"`,
      `"${d.recordedDate}"`,
      `"${d.month}"`,
      `"${d.status}"`
    ].join(',');
  }).join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="finance-deals-${Date.now()}.csv"`);
  res.send(header + rows);
});

export default router;
