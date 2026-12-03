import React, { useState, useEffect } from 'react';
import { Clock, Calendar, Users, Bell, CheckCircle2, Heart, HelpCircle } from 'lucide-react';
import { api } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useOnboardingGuide } from '../components/OnboardingGuide.tsx';
import { CurrencySwitcher } from '../components/CurrencySwitcher.tsx';
import { MyFavoritesSection } from '../components/MyFavoritesSection.tsx';
import type { HrmEmployee, HrmAttendanceRecord, HrmLeaveRecord, InAppNotification } from '../types/index.ts';

interface EmployeeDashboardPageProps {
  navigate: (path: string) => void;
}

export const EmployeeDashboardPage: React.FC<EmployeeDashboardPageProps> = ({ navigate }) => {
  const { user, savedPropertyIds } = useAuth();
  const { openGuide } = useOnboardingGuide();
  const [tab, setTab] = useState<'attendance' | 'leave' | 'directory' | 'favorites' | 'notifications'>('attendance');
  const [employees, setEmployees] = useState<HrmEmployee[]>([]);
  const [attendance, setAttendance] = useState<HrmAttendanceRecord[]>([]);
  const [leaveRecords, setLeaveRecords] = useState<HrmLeaveRecord[]>([]);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [statusMessage, setStatusMessage] = useState('');

  // Leave application state
  const [leaveType, setLeaveType] = useState<'annual' | 'sick' | 'unpaid'>('annual');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');

  const loadData = async () => {
    const [empRes, attRes, leaveRes, notifRes] = await Promise.all([
      api.getHrmEmployees().catch(() => ({ employees: [] })),
      api.getHrmAttendance().catch(() => ({ attendance: [] })),
      api.getHrmLeave().catch(() => ({ leaveRecords: [] })),
      api.getNotifications().catch(() => ({ notifications: [] }))
    ]);
    setEmployees(empRes.employees || []);
    setAttendance(attRes.attendance || []);
    setLeaveRecords(leaveRes.leaveRecords || []);
    setNotifications(notifRes.notifications || []);
  };

  useEffect(() => {
    if (user) loadData();
  }, [user?.id]);

  const myEmployee = employees.find(e => e.userId === user?.id || e.email === user?.email) || employees[0];

  const handleCheckIn = async (status: 'present' | 'remote') => {
    try {
      await api.recordHrmAttendance({
        employeeId: myEmployee?.id || user?.id,
        employeeName: user?.name,
        status,
        checkIn: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      });
      setStatusMessage(`Attendance recorded as ${status}.`);
      await loadData();
    } catch (err: any) {
      setStatusMessage(err.message || 'Unable to log attendance.');
    }
  };

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.applyHrmLeave({
        employeeId: myEmployee?.id || user?.id,
        employeeName: user?.name,
        leaveType,
        startDate,
        endDate,
        reason
      });
      setStatusMessage('Leave request submitted.');
      setStartDate('');
      setEndDate('');
      setReason('');
      await loadData();
    } catch (err: any) {
      setStatusMessage(err.message || 'Unable to submit leave request.');
    }
  };

  return (
    <div
      style={{ backgroundColor: 'var(--theme-bg)', color: 'var(--theme-text)' }}
      className="min-h-screen py-10 transition-colors"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-700 dark:text-amber-400">
              Employee Workspace
            </p>
            <h1 className="font-serif text-3xl font-bold mt-1">Welcome, {user?.name}</h1>
            <p className="text-xs text-stone-500">
              {myEmployee?.designation || user?.designation || user?.role} · {myEmployee?.department || user?.department || 'Operations'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CurrencySwitcher variant="adaptive" />
            <button
              type="button"
              onClick={() => openGuide('tour')}
              title="Dashboard Walkthrough & Feature Guide"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:border-amber-500 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <HelpCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Dashboard Guide</span>
            </button>
            <button
              type="button"
              onClick={() => handleCheckIn('present')}
              className="px-4 py-2 rounded-lg bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 text-xs font-bold cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Check In (Office)</span>
            </button>
            <button
              type="button"
              onClick={() => handleCheckIn('remote')}
              className="px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Check In (Remote)
            </button>
          </div>
        </div>

        {statusMessage && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex justify-between">
            <span>{statusMessage}</span>
            <button type="button" onClick={() => setStatusMessage('')} className="underline cursor-pointer">Dismiss</button>
          </div>
        )}

        <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-stone-200 dark:border-stone-800 text-xs font-semibold">
          {[
            { id: 'attendance', label: 'Attendance Log', icon: Clock },
            { id: 'leave', label: 'Leave Requests', icon: Calendar },
            { id: 'directory', label: 'Team Directory', icon: Users },
            { id: 'favorites', label: `My Favorites (${savedPropertyIds.length})`, icon: Heart },
            { id: 'notifications', label: `Notices (${notifications.filter(n => !n.isRead).length})`, icon: Bell }
          ].map(t => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as any)}
                className={`px-3.5 py-2 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  tab === t.id ? 'bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950' : 'text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {tab === 'attendance' && (
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-stone-50 dark:bg-stone-800/60 border-b border-stone-200 dark:border-stone-800">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Check In</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800 tabular-nums">
                {attendance.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 px-4 text-center text-stone-500">No attendance entries logged yet.</td>
                  </tr>
                ) : (
                  attendance.map(rec => (
                    <tr key={rec.id}>
                      <td className="py-3 px-4 font-mono">{rec.date}</td>
                      <td className="py-3 px-4 font-semibold">{rec.employeeName}</td>
                      <td className="py-3 px-4 capitalize">{rec.status}</td>
                      <td className="py-3 px-4 font-mono">{rec.checkIn || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'leave' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleApplyLeave} className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 space-y-4 text-xs">
              <h3 className="font-serif text-lg font-bold">Request Leave</h3>
              <div>
                <label className="block font-semibold mb-1">Leave Type</label>
                <select value={leaveType} onChange={e => setLeaveType(e.target.value as any)} className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg">
                  <option value="annual">Annual Leave</option>
                  <option value="sick">Sick Leave</option>
                  <option value="unpaid">Unpaid Leave</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Start Date</label>
                  <input type="date" required value={startDate} onChange={e => setStartDate(e.target.value)} className="w-full px-2.5 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">End Date</label>
                  <input type="date" required value={endDate} onChange={e => setEndDate(e.target.value)} className="w-full px-2.5 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Reason</label>
                <textarea rows={3} required value={reason} onChange={e => setReason(e.target.value)} className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg" />
              </div>
              <button type="submit" className="w-full py-2.5 bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 font-bold rounded-lg cursor-pointer">
                Submit Request
              </button>
            </form>

            <div className="lg:col-span-2 space-y-3">
              {leaveRecords.map(lr => (
                <div key={lr.id} className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold capitalize">{lr.leaveType} Leave · {lr.employeeName}</p>
                    <p className="text-xs text-stone-500">{lr.startDate} to {lr.endDate} ({lr.days} days)</p>
                    <p className="text-xs text-stone-600 dark:text-stone-400 mt-1">{lr.reason}</p>
                  </div>
                  <span className="text-xs font-bold uppercase text-amber-700 dark:text-amber-400">{lr.status}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'directory' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {employees.map(emp => (
              <div key={emp.id} className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 p-5 space-y-1">
                <h3 className="font-serif font-bold text-base">{emp.fullName}</h3>
                <p className="text-xs text-amber-700 dark:text-amber-400 font-semibold">{emp.designation}</p>
                <p className="text-xs text-stone-500">{emp.department} · {emp.email}</p>
                {emp.phone && <p className="text-xs text-stone-400">{emp.phone}</p>}
              </div>
            ))}
          </div>
        )}

        {tab === 'favorites' && (
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6">
            <MyFavoritesSection navigate={navigate} />
          </div>
        )}

        {tab === 'notifications' && (
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 divide-y divide-stone-100 dark:divide-stone-800">
            {notifications.map(n => (
              <div key={n.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold">{n.title}</p>
                  <p className="text-xs text-stone-500">{n.message}</p>
                </div>
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={async () => {
                      await api.markNotificationRead(n.id);
                      loadData();
                    }}
                    className="text-xs font-semibold text-amber-600 cursor-pointer"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
