import React, { useState, useEffect } from 'react';
import {
  Image,
  Upload,
  Copy,
  Trash2,
  Search,
  Bell,
  Mail,
  Check,
  Plus
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import type { MediaLibraryItem, NotificationTemplate } from '../../types/index.ts';

interface AdminMediaAndCommsManagerProps {
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export const AdminMediaAndCommsManager: React.FC<AdminMediaAndCommsManagerProps> = ({ onNotify }) => {
  const [subTab, setSubTab] = useState<'media' | 'templates' | 'logs'>('media');
  const [items, setItems] = useState<MediaLibraryItem[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [folderFilter, setFolderFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [extUrl, setExtUrl] = useState('');
  const [extName, setExtName] = useState('');
  const [uploadFolder, setUploadFolder] = useState('general');

  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [editingTpl, setEditingTpl] = useState<NotificationTemplate | null>(null);

  const loadAll = async () => {
    try {
      const [mRes, tRes] = await Promise.all([
        api.getMediaLibrary(),
        api.getNotificationTemplates()
      ]);
      setItems(mRes.items || []);
      setFolders(mRes.folders || ['general', 'properties', 'pages', 'branding']);
      setTemplates(tRes.templates || []);
      setLogs(tRes.logs || []);
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to load media & comms');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      await api.uploadMediaLibrary(files, uploadFolder);
      onNotify('success', `Uploaded ${files.length} file(s) to Media Library.`);
      await loadAll();
    } catch (err: any) {
      onNotify('error', err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleRegisterUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extUrl.trim()) return;
    try {
      await api.registerMediaUrl({
        url: extUrl.trim(),
        originalName: extName.trim() || 'External Media Asset',
        folder: uploadFolder
      });
      setExtUrl('');
      setExtName('');
      onNotify('success', 'External media URL registered in library.');
      await loadAll();
    } catch (err: any) {
      onNotify('error', err.message || 'Registration failed');
    }
  };

  const copyUrl = (id: string, url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const filteredItems = items
    .filter(it => folderFilter === 'all' || it.folder === folderFilter)
    .filter(it => !search.trim() || it.originalName.toLowerCase().includes(search.toLowerCase()) || (it.altText || '').toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-white">Media Library & Communications</h2>
        <p className="text-xs text-stone-600 dark:text-stone-400">
          Centralized asset manager for website & listing photography, plus editable notification email/WhatsApp templates.
        </p>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 bg-white dark:bg-stone-950 p-2 rounded-xl border border-stone-200 dark:border-stone-800 text-xs">
        <button
          onClick={() => setSubTab('media')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold cursor-pointer ${
            subTab === 'media' ? 'bg-amber-600 text-stone-950' : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
          }`}
        >
          <Image className="w-3.5 h-3.5" />
          <span>Media Library ({items.length})</span>
        </button>
        <button
          onClick={() => setSubTab('templates')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold cursor-pointer ${
            subTab === 'templates' ? 'bg-amber-600 text-stone-950' : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
          }`}
        >
          <Mail className="w-3.5 h-3.5" />
          <span>Notification Templates ({templates.length})</span>
        </button>
        <button
          onClick={() => setSubTab('logs')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold cursor-pointer ${
            subTab === 'logs' ? 'bg-amber-600 text-stone-950' : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
          }`}
        >
          <Bell className="w-3.5 h-3.5" />
          <span>Dispatch Logs ({logs.length})</span>
        </button>
      </div>

      {/* MEDIA LIBRARY */}
      {subTab === 'media' && (
        <div className="space-y-5 text-xs">
          <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 grid grid-cols-1 lg:grid-cols-2 gap-4 items-end">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Target Folder</label>
                <select value={uploadFolder} onChange={(e) => setUploadFolder(e.target.value)} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white">
                  <option value="general">General</option>
                  <option value="properties">Properties</option>
                  <option value="branding">Branding</option>
                  <option value="pages">Pages</option>
                  <option value="blog">Blog</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-4 py-2.5 rounded-lg cursor-pointer mt-4">
                <Upload className="w-4 h-4" />
                <span>{uploading ? 'Uploading...' : 'Upload Files'}</span>
                <input type="file" multiple onChange={handleUploadFiles} className="hidden" />
              </label>
            </div>

            <form onSubmit={handleRegisterUrl} className="flex flex-wrap gap-2">
              <input value={extName} onChange={(e) => setExtName(e.target.value)} placeholder="Asset Label" className="w-36 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
              <input required value={extUrl} onChange={(e) => setExtUrl(e.target.value)} placeholder="Register External Image/Video URL..." className="flex-1 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
              <button type="submit" className="px-3.5 py-2 bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 dark:hover:bg-stone-700 text-amber-700 dark:text-amber-300 font-semibold rounded-lg cursor-pointer">
                <Plus className="w-4 h-4 inline" /> Add
              </button>
            </form>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {['all', ...folders].map(f => (
                <button
                  key={f}
                  onClick={() => setFolderFilter(f)}
                  className={`px-3 py-1.5 rounded-lg capitalize cursor-pointer ${folderFilter === f ? 'bg-amber-600 text-stone-950 font-bold' : 'bg-white dark:bg-stone-950 text-stone-600 dark:text-stone-400 border border-stone-200 dark:border-stone-800'}`}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-600 dark:text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search media..." className="pl-8 pr-3 py-1.5 bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-lg text-stone-900 dark:text-white" />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {filteredItems.map(item => (
              <div key={item.id} className="bg-white dark:bg-stone-950 rounded-xl border border-stone-200 dark:border-stone-800 overflow-hidden flex flex-col justify-between">
                <div className="h-32 bg-stone-50 dark:bg-stone-900 overflow-hidden relative">
                  {item.mediaType === 'image' ? (
                    <img src={item.url} alt={item.altText || item.originalName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-stone-600 dark:text-stone-400 uppercase font-mono text-[10px]">{item.mediaType}</div>
                  )}
                  <span className="absolute top-1.5 left-1.5 bg-black/75 text-amber-700 dark:text-amber-300 px-1.5 py-0.5 rounded text-[9px] uppercase">
                    {item.folder}
                  </span>
                </div>
                <div className="p-2.5 space-y-2">
                  <p className="font-semibold text-stone-900 dark:text-white truncate">{item.originalName}</p>
                  <div className="flex items-center justify-between gap-1">
                    <button
                      onClick={() => copyUrl(item.id, item.url)}
                      className="inline-flex items-center gap-1 text-[10px] bg-stone-50 dark:bg-stone-900 hover:bg-stone-200 dark:hover:bg-stone-800 text-amber-700 dark:text-amber-300 px-2 py-1 rounded cursor-pointer"
                    >
                      {copiedId === item.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedId === item.id ? 'Copied' : 'Copy URL'}</span>
                    </button>
                    <button
                      onClick={async () => {
                        await api.deleteMediaItem(item.id);
                        onNotify('success', 'Asset deleted.');
                        await loadAll();
                      }}
                      className="p-1 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TEMPLATES */}
      {subTab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          {templates.map(tpl => (
            <div key={tpl.id} className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-serif text-base font-bold text-amber-600 dark:text-amber-400">{tpl.name}</h4>
                  <span className="text-[10px] font-mono text-stone-600 dark:text-stone-400">{tpl.key}</span>
                </div>
                <button
                  onClick={() => setEditingTpl(tpl)}
                  className="px-3 py-1 bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 dark:hover:bg-stone-700 text-stone-900 dark:text-white rounded cursor-pointer"
                >
                  Edit Template
                </button>
              </div>
              <p className="text-stone-700 dark:text-stone-300"><strong>Subject:</strong> {tpl.subject}</p>
              <p className="text-stone-600 dark:text-stone-400 line-clamp-2">{tpl.emailBody}</p>
            </div>
          ))}

          {editingTpl && (
            <div className="lg:col-span-2 bg-white dark:bg-stone-950 p-6 rounded-2xl border border-amber-500/50 space-y-3">
              <h4 className="font-serif text-base font-bold text-stone-900 dark:text-white">Editing: {editingTpl.name}</h4>
              <input value={editingTpl.subject} onChange={(e) => setEditingTpl({ ...editingTpl, subject: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              <textarea rows={3} value={editingTpl.emailBody} onChange={(e) => setEditingTpl({ ...editingTpl, emailBody: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              <textarea rows={2} value={editingTpl.whatsappBody} onChange={(e) => setEditingTpl({ ...editingTpl, whatsappBody: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              <div className="flex justify-end gap-2">
                <button onClick={() => setEditingTpl(null)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">Cancel</button>
                <button
                  onClick={async () => {
                    await api.updateNotificationTemplate(editingTpl.id, editingTpl);
                    setEditingTpl(null);
                    onNotify('success', 'Notification template saved.');
                    await loadAll();
                  }}
                  className="px-5 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer"
                >
                  Save Template
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* LOGS */}
      {subTab === 'logs' && (
        <div className="bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-x-auto text-xs">
          <table className="w-full text-left border-collapse">
            <thead className="bg-stone-50 dark:bg-stone-900 text-stone-600 dark:text-stone-400 uppercase text-[10px] border-b border-stone-200 dark:border-stone-800">
              <tr>
                <th className="p-3.5">Recipient</th>
                <th className="p-3.5">Channel</th>
                <th className="p-3.5">Purpose</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
              {logs.map(l => (
                <tr key={l.id}>
                  <td className="p-3.5 font-mono text-stone-800 dark:text-stone-200">{l.recipient}</td>
                  <td className="p-3.5 uppercase text-amber-600 dark:text-amber-400">{l.channel}</td>
                  <td className="p-3.5 text-stone-700 dark:text-stone-300">{l.purpose}</td>
                  <td className="p-3.5">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${l.status === 'sent' ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400' : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'}`}>
                      {l.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="p-3.5 text-stone-600 dark:text-stone-400">{new Date(l.timestamp).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
