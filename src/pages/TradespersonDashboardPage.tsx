import React, { useState, useEffect } from 'react';
import {
  Clock,
  DollarSign,
  Send,
  MessageSquare,
  HelpCircle
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useCompany } from '../context/CompanyContext.tsx';
import { useOnboardingGuide } from '../components/OnboardingGuide.tsx';
import { CurrencySwitcher } from '../components/CurrencySwitcher.tsx';
import type { ServiceJob, Tradesperson } from '../types/index.ts';

interface TradespersonDashboardPageProps {
  navigate: (path: string) => void;
}

export const TradespersonDashboardPage: React.FC<TradespersonDashboardPageProps> = () => {
  const { user } = useAuth();
  const { settings, formatPrice } = useCompany();
  const { openGuide } = useOnboardingGuide();
  const baseCurrency = settings?.defaultCurrency || 'USD';
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tpProfile, setTpProfile] = useState<Tradesperson | null>(null);

  // Quote submission modal
  const [quotingJob, setQuotingJob] = useState<ServiceJob | null>(null);
  const [quoteAmount, setQuoteAmount] = useState('');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [submittingQuote, setSubmittingQuote] = useState(false);

  // Messaging modal
  const [messagingJob, setMessagingJob] = useState<ServiceJob | null>(null);
  const [messageText, setMessageText] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchJobsAndProfile = async () => {
    setLoading(true);
    setError('');
    try {
      const pubRes = await api.getPublicServices();
      const myProfile = pubRes.tradespersons.find(t => t.email.toLowerCase() === user?.email.toLowerCase());
      setTpProfile(myProfile || null);

      const jobsRes = await api.getServiceJobs();
      setJobs(jobsRes.jobs);
    } catch (err: any) {
      setError(err.message || 'Unable to load jobs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobsAndProfile();
  }, []);

  const handleQuoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quotingJob) return;
    setSubmittingQuote(true);
    try {
      await api.submitJobQuote(quotingJob.id, {
        amount: Number(quoteAmount),
        notes: quoteNotes
      });
      setFeedback({ type: 'success', text: 'Quote submitted successfully.' });
      setQuotingJob(null);
      setQuoteAmount('');
      setQuoteNotes('');
      await fetchJobsAndProfile();
    } catch (err: any) {
      setFeedback({ type: 'error', text: `Quote submission failed: ${err.message}` });
    } finally {
      setSubmittingQuote(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messagingJob || !messageText.trim()) return;
    setSendingMessage(true);
    try {
      const res = await api.postJobMessage(messagingJob.id, messageText.trim());
      setMessagingJob(res.job);
      setMessageText('');
      await fetchJobsAndProfile();
    } catch (err: any) {
      setFeedback({ type: 'error', text: `Message failed: ${err.message}` });
    } finally {
      setSendingMessage(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 py-10 transition-colors">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-400">
                Verified Trade Contractor Portal {tpProfile?.businessName ? `· ${tpProfile.businessName}` : ''}
              </span>
            </div>
            <h1 className="font-serif text-3xl font-bold text-stone-900 dark:text-white">
              Tradesperson Dashboard
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Welcome, {user?.name}. Review available property mandates, lodge quotes, and communicate with coordinators.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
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
          </div>
        </div>

        {feedback && (
          <div className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}>
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="font-bold px-2 cursor-pointer">✕</button>
          </div>
        )}

        {/* Verification Status Warning if Pending */}
        {error && error.includes('Access pending approval') ? (
          <div className="bg-amber-50 dark:bg-amber-950/30 rounded-2xl border border-amber-200 dark:border-amber-800 p-8 text-center space-y-4 shadow-sm max-w-xl mx-auto">
            <div className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 flex items-center justify-center mx-auto">
              <Clock className="w-6 h-6" />
            </div>
            <h3 className="font-serif text-xl font-bold text-amber-950 dark:text-amber-200">Credential Verification in Progress</h3>
            <p className="text-xs text-amber-900 dark:text-amber-300 leading-relaxed">
              Your contractor profile has been registered. Newly registered tradespeople undergo license and insurance document review by staff before access to open jobs is granted.
            </p>
            <div className="p-3 bg-white dark:bg-stone-900 rounded-xl border border-amber-200 dark:border-amber-800 text-left text-xs space-y-1 text-stone-700 dark:text-stone-300">
              <p><strong>Account Name:</strong> {user?.name}</p>
              <p><strong>Email:</strong> {user?.email}</p>
              <p><strong>Review Status:</strong> <span className="font-bold text-amber-700 dark:text-amber-400">Pending Staff Review</span></p>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-bold text-stone-900 dark:text-white">
                Available Property Service Jobs ({jobs.length})
              </h2>
            </div>

            {loading ? (
              <div className="space-y-4">
                {[1, 2, 3].map(i => (
                  <div key={i} className="h-32 bg-stone-200 dark:bg-stone-800 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : jobs.length === 0 ? (
              <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-12 text-center text-xs text-stone-500 dark:text-stone-400">
                No active property maintenance or renovation jobs are currently open.
              </div>
            ) : (
              <div className="space-y-4">
                {jobs.map(job => (
                  <div
                    key={job.id}
                    className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 shadow-sm space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-100 dark:border-stone-800 pb-3">
                      <div>
                        <span className="text-[10px] font-mono text-stone-400 block">{job.refNumber}</span>
                        <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">{job.title}</h3>
                        <p className="text-xs text-stone-500 dark:text-stone-400">Location: {job.propertyAddress}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                          job.status === 'open'
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                            : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                        }`}>
                          {job.status}
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded">
                          {job.urgency}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                      {job.description}
                    </p>

                    <div className="pt-2 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center justify-between gap-4 text-xs">
                      <div>
                        <span className="text-stone-400">Budget Estimate: </span>
                        <span className="font-bold text-stone-900 dark:text-white tabular-nums">
                          {job.budgetEstimate ? formatPrice(job.budgetEstimate, undefined, baseCurrency) : 'Negotiable'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setMessagingJob(job)}
                          className="inline-flex items-center gap-1.5 border border-stone-300 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Messages ({job.messages.length})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuotingJob(job)}
                          className="inline-flex items-center gap-1.5 bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider cursor-pointer"
                        >
                          <DollarSign className="w-3.5 h-3.5" />
                          <span>Submit Quote</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Quote Modal */}
        {quotingJob && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
            <div className="bg-white dark:bg-stone-900 rounded-2xl w-full max-w-md p-6 shadow-2xl border border-stone-200 dark:border-stone-800 space-y-4 my-8 animate-in fade-in">
              <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-3">
                <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">
                  Submit Quote: {quotingJob.refNumber}
                </h3>
                <button
                  type="button"
                  onClick={() => setQuotingJob(null)}
                  className="text-stone-400 hover:text-stone-700 dark:hover:text-white cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleQuoteSubmit} className="space-y-4 text-xs">
                <div>
                  <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Quote Amount ({baseCurrency}) *</label>
                  <input
                    type="number"
                    required
                    value={quoteAmount}
                    onChange={(e) => setQuoteAmount(e.target.value)}
                    placeholder="e.g. 14500"
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-600"
                  />
                </div>

                <div>
                  <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Notes & Scope Inclusions</label>
                  <textarea
                    rows={4}
                    value={quoteNotes}
                    onChange={(e) => setQuoteNotes(e.target.value)}
                    placeholder="Include material specifications, timeline estimates, warranty terms..."
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-600 resize-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setQuotingJob(null)}
                    className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingQuote}
                    className="px-5 py-2 bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 font-bold rounded-lg uppercase tracking-wider cursor-pointer"
                  >
                    {submittingQuote ? 'Submitting...' : 'Confirm Quote'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Messaging Modal */}
        {messagingJob && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
            <div className="bg-white dark:bg-stone-900 rounded-2xl w-full max-w-lg p-6 shadow-2xl border border-stone-200 dark:border-stone-800 space-y-4 my-8 animate-in fade-in flex flex-col h-[500px]">
              <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-3 flex-shrink-0">
                <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">
                  Job Communications: {messagingJob.refNumber}
                </h3>
                <button
                  type="button"
                  onClick={() => setMessagingJob(null)}
                  className="text-stone-400 hover:text-stone-700 dark:hover:text-white cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Thread List */}
              <div className="flex-1 overflow-y-auto space-y-3 p-2 bg-stone-50 dark:bg-stone-950 rounded-xl border border-stone-100 dark:border-stone-800 text-xs">
                {messagingJob.messages.length === 0 ? (
                  <p className="text-center text-stone-400 py-12">No messages on this job thread yet.</p>
                ) : (
                  messagingJob.messages.map(m => (
                    <div
                      key={m.id}
                      className={`p-3 rounded-xl max-w-[85%] space-y-1 ${
                        m.senderId === user?.id
                          ? 'ml-auto bg-stone-900 dark:bg-amber-600 text-white dark:text-stone-950'
                          : 'mr-auto bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] opacity-75">
                        <span className="font-bold">{m.senderName} ({m.role})</span>
                        <span>{new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      <p className="leading-relaxed">{m.message}</p>
                    </div>
                  ))
                )}
              </div>

              {/* Post Message Form */}
              <form onSubmit={handleSendMessage} className="flex gap-2 flex-shrink-0 pt-2 text-xs">
                <input
                  type="text"
                  required
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder="Type message to client & trade coordinator..."
                  className="flex-1 px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-600"
                />
                <button
                  type="submit"
                  disabled={sendingMessage}
                  className="bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 px-4 py-2 rounded-lg font-bold uppercase tracking-wider cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
