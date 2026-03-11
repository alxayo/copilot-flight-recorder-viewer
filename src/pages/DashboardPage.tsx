import { useState, useEffect, useCallback } from 'react';
import { Loader2, Inbox } from 'lucide-react';
import {
  fetchSessions,
  fetchConfig,
  searchSessions as searchApi,
  type SessionSummary,
  type ConfigResponse,
  type SearchResult,
} from '@/lib/api';
import { SessionCard } from '@/components/SessionCard';
import { SearchBar } from '@/components/SearchBar';
import { RepoSelector } from '@/components/RepoSelector';

export function DashboardPage() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [config, setConfig] = useState<ConfigResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfg, sess] = await Promise.all([fetchConfig(), fetchSessions()]);
      setConfig(cfg);
      setSessions(sess);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const handleSearch = useCallback(async (query: string) => {
    setSearchQuery(query);
    if (!query.trim()) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    try {
      const results = await searchApi(query);
      setSearchResults(results);
    } catch {
      setSearchResults(null);
    } finally {
      setSearching(false);
    }
  }, []);

  const handleConfigChange = useCallback((newConfig: ConfigResponse) => {
    setConfig(newConfig);
    loadData();
  }, [loadData]);

  // Filter sessions by search results if searching
  const displaySessions = searchResults
    ? sessions.filter(s => searchResults.some(r => r.sessionId === s.id))
    : sessions;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Repo selector */}
      {config && (
        <div className="flex items-center justify-between">
          <RepoSelector config={config} onConfigChange={handleConfigChange} />
          <button
            onClick={loadData}
            className="rounded border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:border-foreground/20 transition-colors"
          >
            Refresh
          </button>
        </div>
      )}

      {/* Search */}
      <SearchBar onSearch={handleSearch} />

      {/* Error state */}
      {error && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Search status */}
      {searchQuery && (
        <p className="text-sm text-muted-foreground">
          {searching ? 'Searching…' : `${displaySessions.length} session${displaySessions.length !== 1 ? 's' : ''} matching "${searchQuery}"`}
        </p>
      )}

      {/* Session grid */}
      {displaySessions.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-2">
          {displaySessions.map(session => (
            <SessionCard key={session.id} session={session} />
          ))}
        </div>
      ) : !loading && (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <Inbox className="mb-3 h-12 w-12" />
          <p className="text-lg font-medium">No sessions found</p>
          <p className="text-sm">
            {searchQuery
              ? 'Try a different search term'
              : 'No audit sessions in this repository yet'}
          </p>
        </div>
      )}
    </div>
  );
}
