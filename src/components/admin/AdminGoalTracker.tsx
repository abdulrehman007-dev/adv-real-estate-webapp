import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Target,
  Plus,
  Edit,
  Trash2,
  Search,
  Building2,
  TrendingUp,
  Award,
  CheckCircle2,
  AlertTriangle,
  X,
  RefreshCw,
  Calendar
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { HrmEmployee, EmployeePropertyGoalProgress } from '../../types/index.ts';

interface AdminGoalTrackerProps {
  employees: HrmEmployee[];
  onNotify: (type: 'success' | 'error', message: string) => void;
}

interface CircularProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  colorClass: string;
  trackClass?: string;
  label: string;
  subValue: string;
  targetLabel: string;
}

const CircularProgressRing: React.FC<CircularProgressRingProps> = ({
  percent,
  size = 104,
  strokeWidth = 9,
  colorClass,
  trackClass = 'stroke-stone-200 dark:stroke-stone-800',
  label,
  subValue,
  targetLabel
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex flex-col items-center text-center gap-2">
      <div
        className="relative inline-flex items-center justify-center"
        style={{ width: size, height: size }}
        role="progressbar"
        aria-label={label}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <svg width={size} height={size} className="-rotate-90 overflow-visible">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            className={trackClass}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className={`${colorClass} transition-all duration-700 ease-out`}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center tabular-nums">
          <span className="font-serif text-lg font-bold text-stone-900 dark:text-white leading-none">
            {clamped}%
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mt-1">
            {label}
          </span>
        </div>
      </div>
      <div className="space-y-0.5 tabular-nums">
        <p className="text-xs font-bold text-stone-900 dark:text-white">{subValue}</p>
        <p className="text-[11px] text-stone-500 dark:text-stone-400">of {targetLabel}</p>
      </div>
    </div>
  );
};

export const AdminGoalTracker: React.FC<AdminGoalTrackerProps> = ({
  employees,
  onNotify
}) => {
  const { user, hasPermission } = useAuth();
  const { settings, selectedCurrency, formatPrice } = useCompany();

  const currentMonth = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'achieved' | 'on_track' | 'at_risk'>('all');

  const [goals, setGoals] = useState<EmployeePropertyGoalProgress[]>([]);
  const [summary, setSummary] = useState({
    totalGoals: 0,
    achievedCount: 0,
    atRiskCount: 0,
    averageProgress: 0,
    totalTargetSales: 0,
    totalActualSales: 0,
    totalTargetListings: 0,
    totalActualListings: 0
  });
  const [baseCurrency, setBaseCurrency] = useState(settings?.defaultCurrency || 'USD');
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [formState, setFormState] = useState({
    employeeId: employees[0]?.id || '',
    month: currentMonth,
    targetSalesVolume: '10000000',
    targetListingsCount: '4',
    targetClosedDeals: '2',
    notes: ''
  });

  const canManageGoals = hasPermission('hrm', 'update') || hasPermission('hrm', 'manage');
  const canDeleteGoals =
    hasPermission('hrm', 'delete') ||
    hasPermission('hrm', 'manage') ||
    (hasPermission('hrm', 'update') && user?.role === 'Manager');

  const loadGoals = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getEmployeeGoals(selectedMonth);
      setGoals(res.goals || []);
      setSummary(res.summary);
      if (res.baseCurrency) setBaseCurrency(res.baseCurrency);
    } catch (err: any) {
      onNotify('error', err.message || 'Unable to load employee property goals.');
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, onNotify]);

  useEffect(() => {
    loadGoals();
  }, [loadGoals]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    employees.forEach(e => {
      if (e.department) set.add(e.department);
    });
    return Array.from(set).sort();
  }, [employees]);

  const filteredGoals = useMemo(() => {
    return goals.filter(g => {
      if (departmentFilter !== 'all' && g.department !== departmentFilter) return false;
      if (statusFilter !== 'all' && g.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${g.employeeName} ${g.department} ${g.designation} ${g.month} ${g.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [goals, departmentFilter, statusFilter, searchQuery]);

  const openCreateModal = () => {
    setEditingGoalId(null);
    setFormState({
      employeeId: employees[0]?.id || '',
      month: selectedMonth !== 'all' ? selectedMonth : currentMonth,
      targetSalesVolume: '10000000',
      targetListingsCount: '4',
      targetClosedDeals: '2',
      notes: ''
    });
    setShowModal(true);
  };

  const openEditModal = (goal: EmployeePropertyGoalProgress) => {
    setEditingGoalId(goal.id);
    setFormState({
      employeeId: goal.employeeId,
      month: goal.month,
      targetSalesVolume: String(goal.targetSalesVolume),
      targetListingsCount: String(goal.targetListingsCount),
      targetClosedDeals: goal.targetClosedDeals !== undefined ? String(goal.targetClosedDeals) : '',
      notes: goal.notes || ''
    });
    setShowModal(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.employeeId || !formState.month) return;
    setSaving(true);
    try {
      await api.saveEmployeeGoal({
        id: editingGoalId || undefined,
        employeeId: formState.employeeId,
        month: formState.month,
        targetSalesVolume: Number(formState.targetSalesVolume),
        targetListingsCount: Number(formState.targetListingsCount),
        targetClosedDeals: formState.targetClosedDeals ? Number(formState.targetClosedDeals) : undefined,
        currency: baseCurrency,
        notes: formState.notes.trim() || undefined
      });
      setShowModal(false);
      onNotify('success', editingGoalId ? 'Employee monthly goal updated.' : 'Monthly sales & listing target assigned.');
      await loadGoals();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to save target.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGoal = async (id: string) => {
    try {
      await api.deleteEmployeeGoal(id);
      setConfirmDeleteId(null);
      onNotify('success', 'Goal target removed.');
      await loadGoals();
    } catch (err: any) {
      onNotify('error', err.message || 'Unable to remove target.');
    }
  };

  const overallSalesPct =
    summary.totalTargetSales > 0
      ? Math.min(100, Math.round((summary.totalActualSales / summary.totalTargetSales) * 100))
      : 0;
  const overallListingsPct =
    summary.totalTargetListings > 0
      ? Math.min(100, Math.round((summary.totalActualListings / summary.totalTargetListings) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-white flex items-center gap-2.5">
            <Target className="w-6 h-6 text-amber-600 dark:text-amber-400" />
            <span>Property Goal Tracker</span>
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-1">
            Set monthly sales volume and listing acquisition benchmarks for staff members, tracked live against closed deals and assigned properties.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadGoals}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-900 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Progress</span>
          </button>

          {canManageGoals && (
            <button
              type="button"
              onClick={openCreateModal}
              style={{
                backgroundColor: 'var(--theme-btn-bg)',
                color: 'var(--theme-btn-text)'
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Set Employee Goal</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div
          style={{
            backgroundColor: 'var(--theme-card)',
            borderColor: 'var(--theme-border)',
            borderRadius: 'var(--theme-radius)'
          }}
          className="p-5 border space-y-1.5"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            <span>Target Sales Volume ({selectedCurrency})</span>
            <TrendingUp className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="font-serif text-2xl font-bold text-stone-900 dark:text-white">
            {formatPrice(summary.totalActualSales, undefined, baseCurrency)}
          </p>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            {overallSalesPct}% of {formatPrice(summary.totalTargetSales, undefined, baseCurrency)} target
          </p>
        </div>

        <div
          style={{
            backgroundColor: 'var(--theme-card)',
            borderColor: 'var(--theme-border)',
            borderRadius: 'var(--theme-radius)'
          }}
          className="p-5 border space-y-1.5"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            <span>Monthly Listings Progress</span>
            <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="font-serif text-2xl font-bold text-emerald-700 dark:text-emerald-400">
            {summary.totalActualListings} / {summary.totalTargetListings}
          </p>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            {overallListingsPct}% listing acquisition attainment
          </p>
        </div>

        <div
          style={{
            backgroundColor: 'var(--theme-card)',
            borderColor: 'var(--theme-border)',
            borderRadius: 'var(--theme-radius)'
          }}
          className="p-5 border space-y-1.5"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            <span>Average Team Attainment</span>
            <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="font-serif text-2xl font-bold text-amber-600 dark:text-amber-400">
            {summary.averageProgress}%
          </p>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            Across {summary.totalGoals} tracked goal period(s)
          </p>
        </div>

        <div
          style={{
            backgroundColor: 'var(--theme-card)',
            borderColor: 'var(--theme-border)',
            borderRadius: 'var(--theme-radius)'
          }}
          className="p-5 border space-y-1.5"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            <span>Target Outcomes</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="font-serif text-2xl font-bold text-stone-900 dark:text-white">
            {summary.achievedCount} Achieved
          </p>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            {summary.atRiskCount} needing pipeline focus
          </p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div
        style={{
          backgroundColor: 'var(--theme-card)',
          borderColor: 'var(--theme-border)',
          borderRadius: 'var(--theme-radius)'
        }}
        className="p-4 border flex flex-wrap items-center justify-between gap-3 text-xs"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-2.5 py-1.5">
            <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <button
              type="button"
              onClick={() => setSelectedMonth('all')}
              className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                selectedMonth === 'all'
                  ? 'bg-amber-600 text-stone-950'
                  : 'text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-white'
              }`}
            >
              All Months
            </button>
            <input
              type="month"
              value={selectedMonth === 'all' ? '' : selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value || 'all')}
              aria-label="Filter goals by month"
              className="bg-transparent text-stone-900 dark:text-white font-mono text-xs focus:outline-none cursor-pointer"
            />
          </div>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-1.5 text-stone-900 dark:text-white cursor-pointer"
          >
            <option value="all">All Departments</option>
            {departments.map(dept => (
              <option key={dept} value={dept}>{dept}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-1.5 text-stone-900 dark:text-white cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="achieved">Achieved (100%)</option>
            <option value="on_track">On Track (50–99%)</option>
            <option value="at_risk">At Risk (&lt;50%)</option>
          </select>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search employee, month, notes..."
            className="w-full sm:w-64 pl-8 pr-3 py-1.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {/* Employee Goal Cards with Circular Progress Bars */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-72 rounded-2xl bg-stone-200/70 dark:bg-stone-800/60 animate-pulse" />
          ))}
        </div>
      ) : filteredGoals.length === 0 ? (
        <div
          style={{
            backgroundColor: 'var(--theme-card)',
            borderColor: 'var(--theme-border)',
            borderRadius: 'var(--theme-radius)'
          }}
          className="border p-10 text-center space-y-3"
        >
          <Target className="w-10 h-10 text-amber-500 mx-auto" />
          <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white">
            No Property Goals Found
          </h3>
          <p className="text-xs text-stone-600 dark:text-stone-400 max-w-md mx-auto">
            Assign monthly sales volume and listing acquisition goals to individual staff members to visualize progress with circular attainment gauges.
          </p>
          {canManageGoals && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-4 py-2 rounded-lg text-xs uppercase tracking-wider cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create First Employee Goal</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredGoals.map(goal => {
            const statusTone =
              goal.status === 'achieved'
                ? {
                    text: 'text-emerald-700 dark:text-emerald-400',
                    ring: 'stroke-emerald-600 dark:stroke-emerald-400',
                    label: 'Target Achieved'
                  }
                : goal.status === 'on_track'
                  ? {
                      text: 'text-amber-700 dark:text-amber-400',
                      ring: 'stroke-amber-600 dark:stroke-amber-400',
                      label: 'On Track'
                    }
                  : {
                      text: 'text-rose-700 dark:text-rose-400',
                      ring: 'stroke-rose-600 dark:stroke-rose-400',
                      label: 'Needs Focus'
                    };

            return (
              <div
                key={goal.id}
                style={{
                  backgroundColor: 'var(--theme-card)',
                  borderColor: 'var(--theme-border)',
                  borderRadius: 'var(--theme-radius)',
                  boxShadow: 'var(--theme-shadow)'
                }}
                className="border p-5 flex flex-col justify-between gap-5 transition-colors"
              >
                {/* Employee Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[11px] font-mono text-stone-500 dark:text-stone-400">
                      <span className="font-bold text-amber-700 dark:text-amber-400">{goal.month}</span>
                      <span aria-hidden="true">·</span>
                      <span>{goal.department}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-sans font-bold ${statusTone.text}`}>{statusTone.label}</span>
                    </div>
                    <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white truncate mt-1">
                      {goal.employeeName}
                    </h3>
                    <p className="text-xs text-stone-600 dark:text-stone-400 truncate">
                      {goal.designation}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {canManageGoals && (
                      <button
                        type="button"
                        onClick={() => openEditModal(goal)}
                        title="Edit monthly goal"
                        className="p-1.5 rounded-lg text-stone-500 hover:text-stone-950 dark:text-stone-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-900 cursor-pointer"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {canDeleteGoals && (
                      confirmDeleteId === goal.id ? (
                        <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-800 rounded-lg px-2 py-1 text-[10px]">
                          <button
                            type="button"
                            onClick={() => handleDeleteGoal(goal.id)}
                            className="font-bold text-rose-700 dark:text-rose-300 hover:underline cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-stone-500 hover:text-stone-900 dark:hover:text-white cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(goal.id)}
                          title="Delete goal"
                          className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Dual Circular Progress Bars */}
                <div className="grid grid-cols-2 gap-4 py-2 border-y border-stone-200/80 dark:border-stone-800">
                  <CircularProgressRing
                    percent={goal.salesProgressPercent}
                    label="Sales"
                    colorClass={
                      goal.salesProgressPercent >= 100
                        ? 'stroke-emerald-600 dark:stroke-emerald-400'
                        : goal.salesProgressPercent >= 50
                          ? 'stroke-amber-600 dark:stroke-amber-400'
                          : 'stroke-rose-600 dark:stroke-rose-400'
                    }
                    subValue={formatPrice(goal.actualSalesVolume, undefined, goal.currency || baseCurrency)}
                    targetLabel={formatPrice(goal.targetSalesVolume, undefined, goal.currency || baseCurrency)}
                  />
                  <CircularProgressRing
                    percent={goal.listingsProgressPercent}
                    label="Listings"
                    colorClass={
                      goal.listingsProgressPercent >= 100
                        ? 'stroke-emerald-600 dark:stroke-emerald-400'
                        : goal.listingsProgressPercent >= 50
                          ? 'stroke-sky-600 dark:stroke-sky-400'
                          : 'stroke-rose-600 dark:stroke-rose-400'
                    }
                    subValue={`${goal.actualListingsCount} listing${goal.actualListingsCount === 1 ? '' : 's'}`}
                    targetLabel={`${goal.targetListingsCount} listings`}
                  />
                </div>

                {/* Secondary Operational Context */}
                <div className="space-y-1.5 text-[11px] text-stone-600 dark:text-stone-400 tabular-nums">
                  <div className="flex items-center justify-between">
                    <span>
                      Closed Deals: <strong className="text-stone-900 dark:text-white">{goal.actualClosedDeals}</strong>
                      {goal.targetClosedDeals !== undefined ? ` / ${goal.targetClosedDeals}` : ''}
                    </span>
                    <span>
                      Active Portfolio: <strong className="text-stone-900 dark:text-white">{goal.totalAssignedListings}</strong> properties
                    </span>
                  </div>
                  {goal.notes && (
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-2 italic">
                      {goal.notes}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Goal Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingGoalId ? 'Edit Employee Property Goal' : 'Set Employee Property Goal'}
        >
          <form
            onSubmit={handleSaveGoal}
            className="w-full max-w-lg bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <div>
                <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white">
                  {editingGoalId ? 'Update Monthly Property Goal' : 'Set Employee Property Goal'}
                </h3>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  Progress calculates automatically from monthly closed deal volume and assigned listings.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-stone-500 hover:text-stone-950 dark:text-stone-400 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1 font-medium">Employee *</label>
                <select
                  required
                  value={formState.employeeId}
                  onChange={(e) => setFormState(prev => ({ ...prev, employeeId: e.target.value }))}
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                >
                  <option value="">Select Employee...</option>
                  {employees.map(emp => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.department})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1 font-medium">Target Month *</label>
                <input
                  type="month"
                  required
                  value={formState.month}
                  onChange={(e) => setFormState(prev => ({ ...prev, month: e.target.value }))}
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1 font-medium">
                  Sales Volume Target ({baseCurrency}) *
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="50000"
                  value={formState.targetSalesVolume}
                  onChange={(e) => setFormState(prev => ({ ...prev, targetSalesVolume: e.target.value }))}
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1 font-medium">
                  New Listings Target *
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="1"
                  value={formState.targetListingsCount}
                  onChange={(e) => setFormState(prev => ({ ...prev, targetListingsCount: e.target.value }))}
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1 font-medium">
                  Closed Deals Benchmark (Optional)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={formState.targetClosedDeals}
                  onChange={(e) => setFormState(prev => ({ ...prev, targetClosedDeals: e.target.value }))}
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-stone-600 dark:text-stone-400 mb-1 font-medium">
                  Manager Advisory Notes
                </label>
                <textarea
                  rows={2}
                  value={formState.notes}
                  onChange={(e) => setFormState(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="Optional focus regions, luxury tiers, or commission milestones..."
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                />
              </div>
            </div>

            {goals.some(g => g.employeeId === formState.employeeId && g.month === formState.month && g.id !== editingGoalId) && (
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 flex items-center gap-2 text-[11px]">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>A goal already exists for this employee and month — saving will update that benchmark.</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-stone-200 dark:border-stone-800">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Goal'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
