import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  Copy,
  ExternalLink,
  LogOut,
  PictureInPicture2,
  Plus,
  RefreshCw,
  Shield,
  VideoOff,
} from 'lucide-react';
import {
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from '../lib/firebaseAuth';
import type { ConferenceRecord, MeetSpace, MeetSpaceConfig } from '../types';
import { ConfirmModal } from './ConfirmModal';

interface MeetPanelProps {
  isAvatarLive: boolean;
  onTogglePip: () => void;
  isPipActive: boolean;
}

type PendingMutation =
  | {
      type: 'update_settings';
      spaceId: string;
      config: MeetSpaceConfig;
    }
  | {
      type: 'end_conference';
      spaceId: string;
    };

export function MeetPanel({
  isAvatarLive,
  onTogglePip,
  isPipActive,
}: MeetPanelProps) {
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeSpace, setActiveSpace] = useState<MeetSpace | null>(null);
  const [accessType, setAccessType] = useState<'OPEN' | 'TRUSTED' | 'RESTRICTED'>('TRUSTED');
  const [entryPointAccess, setEntryPointAccess] = useState<'ALL' | 'CREATOR_APP_ONLY'>('ALL');
  const [isCreatingSpace, setIsCreatingSpace] = useState(false);
  const [meetError, setMeetError] = useState<string | null>(null);
  const [meetNotice, setMeetNotice] = useState<string | null>(null);
  const [copiedUri, setCopiedUri] = useState(false);

  const [records, setRecords] = useState<ConferenceRecord[]>([]);
  const [isLoadingRecords, setIsLoadingRecords] = useState(false);

  const [pendingMutation, setPendingMutation] = useState<PendingMutation | null>(null);
  const [isApplyingMutation, setIsApplyingMutation] = useState(false);

  const fetchRecords = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setIsLoadingRecords(true);
    try {
      const res = await fetch('/api/meet/records', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.conferenceRecords)) {
        setRecords(data.conferenceRecords);
      }
    } catch {
      // Quietly handle if user has no conference records yet
    } finally {
      setIsLoadingRecords(false);
    }
  }, []);

  useEffect(() => {
    const unsub = initAuth(
      (authedUser) => {
        setUser(authedUser);
        setNeedsAuth(false);
        fetchRecords();
      },
      (partialUser) => {
        setUser(partialUser);
        setNeedsAuth(true);
      }
    );
    return () => unsub();
  }, [fetchRecords]);

  const handleLogin = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setNeedsAuth(false);
      await fetchRecords();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled or failed.';
      setAuthError(msg);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setNeedsAuth(true);
    setActiveSpace(null);
    setRecords([]);
    setMeetNotice(null);
    setMeetError(null);
  };

  const handleCreateSpace = async () => {
    const token = getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setIsCreatingSpace(true);
    setMeetError(null);
    setMeetNotice(null);
    try {
      const res = await fetch('/api/meet/spaces', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          config: {
            accessType,
            entryPointAccess,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) setNeedsAuth(true);
        throw new Error(data.error || 'Could not create Google Meet space.');
      }
      setActiveSpace(data as MeetSpace);
      setMeetNotice(`Meet room ${data.meetingCode} created and ready.`);
    } catch (err: unknown) {
      setMeetError(err instanceof Error ? err.message : 'Failed to create Meet space.');
    } finally {
      setIsCreatingSpace(false);
    }
  };

  const handleCopyUri = async () => {
    if (!activeSpace?.meetingUri) return;
    await navigator.clipboard.writeText(activeSpace.meetingUri);
    setCopiedUri(true);
    setTimeout(() => setCopiedUri(false), 1800);
  };

  const extractSpaceId = (spaceName: string) =>
    spaceName.startsWith('spaces/') ? spaceName.slice('spaces/'.length) : spaceName;

  const handleConfirmMutation = async () => {
    if (!pendingMutation) return;
    const token = getAccessToken();
    if (!token) {
      setPendingMutation(null);
      setNeedsAuth(true);
      return;
    }

    setIsApplyingMutation(true);
    setMeetError(null);
    setMeetNotice(null);

    try {
      if (pendingMutation.type === 'update_settings') {
        const res = await fetch(
          `/api/meet/spaces/${encodeURIComponent(pendingMutation.spaceId)}`,
          {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              config: pendingMutation.config,
              updateMask: 'config.accessType,config.entryPointAccess',
            }),
          }
        );
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to update Meet space settings.');
        }
        setActiveSpace(data as MeetSpace);
        setMeetNotice('Meeting access settings updated.');
      } else if (pendingMutation.type === 'end_conference') {
        const res = await fetch(
          `/api/meet/spaces/${encodeURIComponent(pendingMutation.spaceId)}/end`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
          }
        );
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'No active conference found or unable to end.');
        }
        setMeetNotice('Active conference ended.');
        await fetchRecords();
      }
    } catch (err: unknown) {
      setMeetError(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setIsApplyingMutation(false);
      setPendingMutation(null);
    }
  };

  const formatTimestamp = (iso?: string) => {
    if (!iso) return 'In progress';
    try {
      return new Intl.DateTimeFormat(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <div className="h-full rounded-xl border border-slate-200/90 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Google Meet Room &amp; Access
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Create a Google Meet room, manage access settings, and float your lip-synced avatar into the call.
          </p>
        </div>

        {!needsAuth && user && (
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-slate-600">
              {user.email || user.displayName}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        )}
      </div>

      {needsAuth ? (
        <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 p-5 sm:flex-row sm:items-center">
          <div className="max-w-lg">
            <p className="text-sm font-medium text-slate-900">
              Connect your Google account for Google Meet
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Sign in with Google to create live Meet rooms, adjust participant access settings, and view recent conference history.
            </p>
            {authError && (
              <p className="mt-2 text-xs font-medium text-red-600">{authError}</p>
            )}
          </div>

          <button
            type="button"
            onClick={handleLogin}
            disabled={isSigningIn}
            className="gsi-material-button shrink-0"
          >
            <div className="gsi-material-button-content-wrapper">
              <div className="gsi-material-button-icon">
                <svg
                  version="1.1"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  style={{ display: 'block' }}
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                  <path fill="none" d="M0 0h48v48H0z" />
                </svg>
              </div>
              <span className="gsi-material-button-contents">
                {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
              </span>
            </div>
          </button>
        </div>
      ) : (
        <div className="mt-5 space-y-6">
          {/* Room creation & active space controls */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="meet-access-type"
                className="block text-xs font-medium text-slate-700"
              >
                Access Policy
              </label>
              <select
                id="meet-access-type"
                value={accessType}
                onChange={(e) =>
                  setAccessType(
                    e.target.value as 'OPEN' | 'TRUSTED' | 'RESTRICTED'
                  )
                }
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="OPEN">Open (Anyone with link)</option>
                <option value="TRUSTED">Trusted (Org & invited)</option>
                <option value="RESTRICTED">Restricted (Invited only)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="meet-entry-access"
                className="block text-xs font-medium text-slate-700"
              >
                Entry Points
              </label>
              <select
                id="meet-entry-access"
                value={entryPointAccess}
                onChange={(e) =>
                  setEntryPointAccess(
                    e.target.value as 'ALL' | 'CREATOR_APP_ONLY'
                  )
                }
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="ALL">All Google Meet entry points</option>
                <option value="CREATOR_APP_ONLY">App-created links only</option>
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={handleCreateSpace}
                disabled={isCreatingSpace}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                {isCreatingSpace ? 'Creating Room...' : 'Create Meet Space'}
              </button>
            </div>
          </div>

          {meetError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {meetError}
            </div>
          )}

          {meetNotice && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {meetNotice}
            </div>
          )}

          {activeSpace && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>Active Space</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums font-medium text-slate-700">
                      {activeSpace.meetingCode}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {activeSpace.config?.accessType || accessType}
                    </span>
                  </div>
                  <a
                    href={activeSpace.meetingUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1.5 font-mono text-sm font-medium text-blue-600 hover:underline"
                  >
                    {activeSpace.meetingUri}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyUri}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
                  >
                    {copiedUri ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Link
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onTogglePip}
                    disabled={!isAvatarLive}
                    title={
                      isAvatarLive
                        ? 'Float live avatar video for Meet tab/window sharing'
                        : 'Start Live Video first to pop out your avatar'
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                  >
                    <PictureInPicture2 className="h-3.5 w-3.5" />
                    {isPipActive ? 'Close Pop-Out' : 'Pop Out Avatar'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setPendingMutation({
                        type: 'update_settings',
                        spaceId: extractSpaceId(activeSpace.name),
                        config: {
                          accessType,
                          entryPointAccess,
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
                  >
                    <Shield className="h-3.5 w-3.5" />
                    Update Settings
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setPendingMutation({
                        type: 'end_conference',
                        spaceId: extractSpaceId(activeSpace.name),
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 whitespace-nowrap"
                  >
                    <VideoOff className="h-3.5 w-3.5" />
                    End Call
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Recent Conference Records */}
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Recent Conference History
              </h3>
              <button
                type="button"
                onClick={fetchRecords}
                disabled={isLoadingRecords}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isLoadingRecords ? 'animate-spin' : ''}`}
                />
                Refresh
              </button>
            </div>

            {isLoadingRecords ? (
              <div className="mt-3 space-y-2">
                <div className="h-9 rounded-lg bg-slate-100" />
                <div className="h-9 rounded-lg bg-slate-100" />
              </div>
            ) : records.length === 0 ? (
              <p className="mt-3 rounded-lg border border-dashed border-slate-200 px-4 py-4 text-xs text-slate-500">
                No past Google Meet conference records returned for this account yet. Create a space above to start your first session.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 font-medium">Record</th>
                      <th className="px-3 py-2.5 font-medium">Started</th>
                      <th className="px-3 py-2.5 text-right font-medium">Ended</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {records.map((rec) => (
                      <tr key={rec.name} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-mono text-slate-800">
                          {rec.name.replace('conferenceRecords/', '')}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums text-slate-600">
                          {formatTimestamp(rec.startTime)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                          {formatTimestamp(rec.endTime)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingMutation)}
        title={
          pendingMutation?.type === 'end_conference'
            ? 'End active Google Meet conference?'
            : 'Update Google Meet room settings?'
        }
        description={
          pendingMutation?.type === 'end_conference'
            ? `This will immediately end the active call in Meet space "${pendingMutation.spaceId}" for all connected participants.`
            : pendingMutation?.type === 'update_settings'
              ? `Update Meet space "${pendingMutation.spaceId}" to access policy "${pendingMutation.config.accessType}" and entry points "${pendingMutation.config.entryPointAccess}"?`
              : ''
        }
        confirmLabel={
          pendingMutation?.type === 'end_conference'
            ? 'End Conference'
            : 'Confirm Update'
        }
        destructive={pendingMutation?.type === 'end_conference'}
        isBusy={isApplyingMutation}
        onConfirm={handleConfirmMutation}
        onCancel={() => setPendingMutation(null)}
      />
    </div>
  );
}
