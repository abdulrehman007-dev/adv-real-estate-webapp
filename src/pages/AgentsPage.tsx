import React, { useState, useEffect } from 'react';
import { User as UserIcon, Phone, Mail, MessageSquare, ArrowLeft, Globe } from 'lucide-react';
import { api } from '../lib/api.ts';
import { PropertyCard } from '../components/PropertyCard.tsx';
import { useCompany } from '../context/CompanyContext.tsx';
import type { Property, DynamicPageCustomConfig } from '../types/index.ts';

interface AgentsPageProps {
  agentId?: string;
  navigate: (path: string) => void;
  pageCustomConfig?: DynamicPageCustomConfig;
}

export const AgentsPage: React.FC<AgentsPageProps> = ({ agentId, navigate, pageCustomConfig }) => {
  const { t, selectedLanguage } = useCompany();
  const tx = (customVal: string | undefined, key: string, fallback: string) =>
    selectedLanguage !== 'en' ? t(key, customVal || fallback) : (customVal || t(key, fallback));
  const [agents, setAgents] = useState<any[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<any>(null);
  const [agentProperties, setAgentProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        if (agentId) {
          const res = await api.getAgentProfile(agentId);
          setSelectedAgent(res.agent);
          setAgentProperties(res.properties || []);
        } else {
          const res = await api.getAgents();
          setAgents(res.agents || []);
          setSelectedAgent(null);
        }
      } catch (err) {
        console.warn('Failed to load agents:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [agentId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-stone-50 dark:bg-stone-950 flex items-center justify-center p-8">
        <div className="w-8 h-8 border-4 border-amber-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (agentId && selectedAgent) {
    return (
      <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <button
            type="button"
            onClick={() => navigate('/agents')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-900 dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>All Advisors & Agents</span>
          </button>

          <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-8 sm:p-10 shadow-sm flex flex-col md:flex-row gap-8 items-start">
            {selectedAgent.avatarUrl ? (
              <img
                src={selectedAgent.avatarUrl}
                alt={selectedAgent.name}
                referrerPolicy="no-referrer"
                className="w-32 h-32 rounded-2xl object-cover shrink-0 border border-stone-200 dark:border-stone-700"
              />
            ) : (
              <div className="w-32 h-32 rounded-2xl bg-stone-900 text-amber-400 flex items-center justify-center shrink-0">
                <UserIcon className="w-12 h-12" />
              </div>
            )}

            <div className="space-y-4 flex-1">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-amber-700 dark:text-amber-400">
                  {selectedAgent.designation || selectedAgent.role}
                </p>
                <h1 className="font-serif text-3xl sm:text-4xl font-bold mt-1">{selectedAgent.name}</h1>
                {selectedAgent.department && (
                  <p className="text-xs text-stone-500 mt-0.5">{selectedAgent.department} Division</p>
                )}
              </div>

              {selectedAgent.bio && (
                <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed max-w-3xl">
                  {selectedAgent.bio}
                </p>
              )}

              {selectedAgent.languagesSpoken && selectedAgent.languagesSpoken.length > 0 && (
                <div className="flex items-center gap-2 text-xs text-stone-500">
                  <Globe className="w-3.5 h-3.5 text-amber-600" />
                  <span>Languages: {selectedAgent.languagesSpoken.join(', ')}</span>
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-2 text-xs">
                {selectedAgent.phone && (
                  <a
                    href={`tel:${selectedAgent.phone}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-stone-900 text-white font-semibold"
                  >
                    <Phone className="w-3.5 h-3.5 text-amber-400" />
                    <span>{selectedAgent.phone}</span>
                  </a>
                )}
                {selectedAgent.email && (
                  <a
                    href={`mailto:${selectedAgent.email}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 font-semibold"
                  >
                    <Mail className="w-3.5 h-3.5 text-amber-600" />
                    <span>{selectedAgent.email}</span>
                  </a>
                )}
                {selectedAgent.whatsappNumber && (
                  <a
                    href={`https://wa.me/${selectedAgent.whatsappNumber.replace(/[^0-9]/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <h2 className="font-serif text-2xl font-bold">
              Active Listings Represented ({agentProperties.length})
            </h2>
            {agentProperties.length === 0 ? (
              <p className="text-xs text-stone-500">No published listings currently assigned to this advisor.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {agentProperties.map(p => (
                  <PropertyCard
                    key={p.id}
                    property={p}
                    onSelect={(prop) => navigate(`/properties/${prop.slug || prop.id}`)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="border-b border-stone-200 dark:border-stone-800 pb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-700 dark:text-amber-400">
            {tx(pageCustomConfig?.bannerEyebrow, 'nav.agents', 'Global Brokerage Team')}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold mt-1">
            {tx(pageCustomConfig?.bannerTitle, 'page.agentsTitle', 'Private Property Advisors & Agents')}
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
            {tx(
              pageCustomConfig?.bannerSubtitle,
              'page.agentsSubtitle',
              'Connect directly with our verified sales representatives and international directors.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {agents.map(ag => (
            <div
              key={ag.id}
              onClick={() => navigate(`/agents/${ag.id}`)}
              className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 space-y-4 cursor-pointer luxury-card"
            >
              <div className="flex items-center gap-4">
                {ag.avatarUrl ? (
                  <img
                    src={ag.avatarUrl}
                    alt={ag.name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-xl object-cover shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-stone-900 text-amber-400 flex items-center justify-center shrink-0">
                    <UserIcon className="w-7 h-7" />
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="font-serif text-lg font-bold truncate">{ag.name}</h2>
                  <p className="text-xs text-amber-700 dark:text-amber-400 font-semibold truncate">
                    {ag.designation || ag.role}
                  </p>
                  <p className="text-[11px] text-stone-500">{ag.listingsCount || 0} active listings</p>
                </div>
              </div>
              {ag.bio && (
                <p className="text-xs text-stone-600 dark:text-stone-400 line-clamp-2">{ag.bio}</p>
              )}
              <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-xs">
                <span className="text-stone-500 truncate">{ag.email}</span>
                <span className="font-semibold text-amber-700 dark:text-amber-400 shrink-0">View Profile →</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
