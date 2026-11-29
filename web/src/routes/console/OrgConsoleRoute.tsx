// OrgConsoleRoute — the org admin console (phase 12): profile, departments,
// mailboxes + bulk CSV, users (roles, offboard with continuity routing),
// addresses (group/distribution/role/catch-all), company signature templates
// with {{field}} resolver, org audit, DSAR queue. Domains live in their own
// route; shared mailboxes in the shared route; IP restrictions + SSO in
// settings/security.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { toast } from '@/stores/toast';
import { usePageTitle } from '@/hooks';
import { Button, Field, Input, Select, Skeleton, Textarea } from '@/design';
import { Panel } from '@/components/Banner';
import type { DsarItem, OrgAuditEvent, OrgAddressRow } from '@/lib/types';

const TABS = ['Profile', 'Departments', 'Mailboxes', 'Users', 'Addresses', 'Signatures', 'Audit', 'DSAR'] as const;
type Tab = (typeof TABS)[number];

export function OrgConsoleRoute() {
  usePageTitle('Org console');
  const [tab, setTab] = useState<Tab>('Profile');
  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-4">
      <div>
        <h1 className="text-lg font-semibold">Org console</h1>
        <p className="text-sm text-ink-soft">
          Organisation-wide administration.{' '}
          <Link className="underline" to="/settings/domains">Domains</Link> ·{' '}
          <Link className="underline" to="/settings/security">Security (IP restrictions, SSO)</Link> ·{' '}
          <Link className="underline" to="/shared">Shared mailboxes</Link>
        </p>
      </div>
      <div className="flex flex-wrap gap-1">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`text-sm px-3 py-1.5 rounded ${tab === t ? 'bg-accent text-white' : 'bg-canvas text-ink-soft hover:text-ink'}`}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === 'Profile' && <ProfileSection />}
      {tab === 'Departments' && <DepartmentsSection />}
      {tab === 'Mailboxes' && <MailboxesSection />}
      {tab === 'Users' && <UsersSection />}
      {tab === 'Addresses' && <AddressesSection />}
      {tab === 'Signatures' && <SignaturesSection />}
      {tab === 'Audit' && <AuditSection />}
      {tab === 'DSAR' && <DsarSection />}
    </div>
  );
}

// ---- Profile ----

function ProfileSection() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['org-profile2'], queryFn: () => api.org.orgProfile() });
  const [name, setName] = useState('');
  const [addr, setAddr] = useState('');
  const [site, setSite] = useState('');
  useEffect(() => {
    if (q.data) { setName(q.data.display_name ?? ''); setAddr(q.data.physical_address ?? ''); setSite(q.data.website ?? ''); }
  }, [q.data]);
  const save = useMutation({
    mutationFn: () => api.org.updateOrgProfile({ display_name: name, physical_address: addr, website: site }),
    onSuccess: () => { toast('success', 'Profile saved'); qc.invalidateQueries({ queryKey: ['org-profile'] }); },
    onError: (e) => toast('error', 'Save failed', errorMessage(e)),
  });
  if (q.isLoading) return <Skeleton className="h-32 w-full" />;
  return (
    <Panel title="Organisation profile">
      <div className="space-y-3">
        <Field label="Display name" hint="Shown on invoices and outbound mail headers"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Registered physical address"><Textarea rows={2} value={addr} onChange={(e) => setAddr(e.target.value)} /></Field>
        <Field label="Website"><Input value={site} onChange={(e) => setSite(e.target.value)} /></Field>
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => save.mutate()} loading={save.isPending}>Save</Button>
        </div>
      </div>
    </Panel>
  );
}

// ---- Departments ----

function DepartmentsSection() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['departments'], queryFn: () => api.org.departments() });
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const create = useMutation({
    mutationFn: () => api.org.createDepartment(name, desc),
    onSuccess: () => { toast('success', 'Department created'); qc.invalidateQueries({ queryKey: ['departments'] }); setName(''); setDesc(''); },
    onError: (e) => toast('error', 'Create failed', errorMessage(e)),
  });
  const del = useMutation({
    mutationFn: (id: string) => api.org.deleteDepartment(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['departments'] }),
    onError: (e) => toast('error', 'Delete failed', errorMessage(e)),
  });
  return (
    <Panel title="Departments">
      <div className="space-y-1">
        {q.data?.map((d) => (
          <div key={d.id} className="flex items-center justify-between text-sm border-b border-line py-2">
            <div>
              <span className="font-medium">{d.name}</span>
              {d.description && <span className="text-ink-soft ml-2">{d.description}</span>}
              <span className="text-ink-mute ml-2 text-xs">{d.member_count} member(s)</span>
            </div>
            <Button variant="ghost" onClick={() => del.mutate(d.id)}>Remove</Button>
          </div>
        ))}
        {q.data?.length === 0 && <p className="text-sm text-ink-soft">No departments yet.</p>}
      </div>
      <div className="flex items-end gap-2 border-t border-line pt-3">
        <Field label="New department"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Description"><Input value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
        <Button variant="primary" disabled={!name} onClick={() => create.mutate()} loading={create.isPending}>Add</Button>
      </div>
    </Panel>
  );
}

// ---- Mailboxes + bulk CSV ----

function MailboxesSection() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['mailboxes'], queryFn: () => api.mailboxes() });
  const [csv, setCsv] = useState('');
  const [results, setResults] = useState<{ created: number; results: { row: number; email: string; ok: boolean; error?: string; temp_password?: string }[] } | null>(null);
  const bulk = useMutation({
    mutationFn: () => api.org.bulkMailboxes(csv),
    onSuccess: (r) => { setResults(r); qc.invalidateQueries({ queryKey: ['mailboxes'] }); },
    onError: (e) => toast('error', 'Import failed', errorMessage(e)),
  });
  return (
    <div className="space-y-4">
      <Panel title={`Mailboxes (${q.data?.length ?? 0})`}>
        <div className="space-y-1">
          {q.data?.slice(0, 30).map((m) => (
            <div key={m.id} className="text-sm border-b border-line py-1 flex justify-between">
              <span>{m.address}</span>
              <span className="text-ink-mute text-xs">{m.kind}</span>
            </div>
          ))}
        </div>
      </Panel>
      <Panel title="Bulk CSV import">
        <p className="text-xs text-ink-soft">One mailbox per line: <code>email,display_name</code>. A temporary password is generated for each created user — shown once after import.</p>
        <Textarea rows={5} value={csv} placeholder={'naledi@acme.co.za,Naledi Mokoena\nsipho@acme.co.za,Sipho D'} onChange={(e) => setCsv(e.target.value)} />
        <div className="flex justify-between items-center">
          <Button variant="ghost" onClick={() => setCsv('Email,Display name\n')}>Template</Button>
          <Button variant="primary" disabled={!csv.trim()} onClick={() => bulk.mutate()} loading={bulk.isPending}>Import</Button>
        </div>
        {results && (
          <div className="border border-line rounded p-3 text-sm space-y-1">
            <p className="font-medium">{results.created} created</p>
            {results.results.map((r) => (
              <p key={r.row} className={r.ok ? 'text-success' : 'text-danger'}>
                Row {r.row} · {r.email}{r.ok ? ` — temp password: ${r.temp_password}` : ` — ${r.error}`}
              </p>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

// ---- Users ----

function UsersSection() {
  const qc = useQueryClient();
  const usersQ = useQuery({ queryKey: ['org-users'], queryFn: () => api.org.users() });
  const depsQ = useQuery({ queryKey: ['departments'], queryFn: () => api.org.departments() });
  const mbQ = useQuery({ queryKey: ['mailboxes'], queryFn: () => api.mailboxes() });
  const [offboardFor, setOffboardFor] = useState<{ id: string; email: string } | null>(null);
  const [continuity, setContinuity] = useState('');

  const patch = useMutation({
    mutationFn: ({ id, ...body }: { id: string; role?: string; department_id?: string }) => api.org.patchOrgUser(id, body),
    onSuccess: () => { toast('success', 'User updated'); qc.invalidateQueries({ queryKey: ['org-users'] }); },
    onError: (e) => toast('error', 'Update failed', errorMessage(e)),
  });
  const offboard = useMutation({
    mutationFn: () => api.org.offboardUser(offboardFor!.id, continuity),
    onSuccess: (note) => { toast('success', 'Offboarded', note); setOffboardFor(null); qc.invalidateQueries({ queryKey: ['org-users'] }); },
    onError: (e) => toast('error', 'Offboard failed', errorMessage(e)),
  });
  const suspend = useMutation({
    mutationFn: ({ id, suspended }: { id: string; suspended: boolean }) =>
      suspended ? api.org.suspendUser(id) : api.org.resumeOrgUser(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['org-users'] }),
    onError: (e) => toast('error', 'Failed', errorMessage(e)),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => api.org.revokeUserSessions(id),
    onSuccess: () => toast('success', 'All sessions revoked'),
    onError: (e) => toast('error', 'Failed', errorMessage(e)),
  });

  return (
    <Panel title="Users">
      <div className="space-y-2">
        {usersQ.data?.map((u) => (
          <div key={u.id} className="border border-line rounded p-3 flex flex-wrap items-center gap-3 justify-between text-sm">
            <div className="min-w-40">
              <span className="font-medium">{u.display_name || u.email}</span>
              <span className="text-ink-soft ml-2">{u.email}</span>
              {u.suspended && <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-danger/10 text-danger">suspended</span>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={u.role === 'owner' ? 'owner' : u.role === 'admin' ? 'admin' : 'member'}
                onChange={(e) => patch.mutate({ id: u.id, role: e.target.value === 'member' ? 'member' : e.target.value })}
              >
                <option value="owner">owner</option><option value="admin">admin</option><option value="member">member</option>
              </Select>
              <Select value="" onChange={(e) => e.target.value && patch.mutate({ id: u.id, department_id: e.target.value })}>
                <option value="">department…</option>
                {depsQ.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
              <Button variant="ghost" onClick={() => revoke.mutate(u.id)}>Revoke sessions</Button>
              <Button variant="ghost" onClick={() => suspend.mutate({ id: u.id, suspended: !u.suspended })}>
                {u.suspended ? 'Resume' : 'Suspend'}
              </Button>
              <Button variant="ghost" onClick={() => setOffboardFor({ id: u.id, email: u.email })}>Offboard…</Button>
            </div>
          </div>
        ))}
      </div>

      {offboardFor && (
        <div className="border border-danger/30 rounded p-3 space-y-2">
          <p className="text-sm font-medium">Offboard {offboardFor.email}</p>
          <p className="text-xs text-ink-soft">Suspends the account, revokes every session, pauses their mailbox, and re-points their addresses to a colleague's mailbox so inbound mail keeps flowing.</p>
          <Field label="Continuity mailbox">
            <Select value={continuity} onChange={(e) => setContinuity(e.target.value)}>
              <option value="">Choose…</option>
              {mbQ.data?.filter((m) => m.kind === 'personal').map((m) => <option key={m.id} value={m.id}>{m.address}</option>)}
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOffboardFor(null)}>Cancel</Button>
            <Button variant="danger" disabled={!continuity} onClick={() => offboard.mutate()} loading={offboard.isPending}>Offboard</Button>
          </div>
        </div>
      )}
    </Panel>
  );
}

// ---- Addresses ----

function AddressesSection() {
  const qc = useQueryClient();
  const addrQ = useQuery({ queryKey: ['addresses'], queryFn: () => apiOrgListAddresses() });
  const domQ = useQuery({ queryKey: ['domains'], queryFn: () => api.listDomains() });
  const mbQ = useQuery({ queryKey: ['mailboxes'], queryFn: () => api.mailboxes() });
  const [local, setLocal] = useState('');
  const [kind, setKind] = useState('group');
  const [domainId, setDomainId] = useState('');
  const [mailboxId, setMailboxId] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const [memberInput, setMemberInput] = useState('');

  const create = useMutation({
    mutationFn: () => api.org.createOrgAddress({
      local, domain_id: domainId, kind,
      mailbox_id: kind === 'role' || kind === 'catch_all' ? mailboxId : undefined,
      members: kind === 'group' || kind === 'distribution' ? members : undefined,
    }),
    onSuccess: () => { toast('success', 'Address created'); qc.invalidateQueries({ queryKey: ['addresses'] }); setLocal(''); setMembers([]); },
    onError: (e) => toast('error', 'Create failed', errorMessage(e)),
  });
  return (
    <Panel title="Addresses — groups, distribution lists, roles, catch-all">
      <div className="space-y-1">
        {addrQ.data?.filter((a) => ['group', 'distribution', 'role', 'catch_all'].includes(a.kind)).map((a) => (
          <div key={a.id} className="flex items-center justify-between text-sm border-b border-line py-1">
            <span><span className="font-medium">{a.local}</span> <span className="text-ink-mute text-xs">· {a.kind.replace('_', '-')}</span></span>
            <span className="text-ink-mute text-xs">{Array.isArray(a.members) && a.members.length > 0 ? `${a.members.length} member(s)` : ''}</span>
          </div>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-3 border-t border-line pt-3">
        <Field label="Local part"><Input value={local} onChange={(e) => setLocal(e.target.value)} placeholder="team" /></Field>
        <Field label="Kind">
          <Select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="group">group — fan-out to member mailboxes</option>
            <option value="distribution">distribution — member address list</option>
            <option value="role">role — shared role mailbox front</option>
            <option value="catch_all">catch-all — domain fallback</option>
          </Select>
        </Field>
        <Field label="Domain">
          <Select value={domainId} onChange={(e) => setDomainId(e.target.value)}>
            <option value="">Choose…</option>
            {domQ.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
        </Field>
        {(kind === 'role' || kind === 'catch_all') && (
          <Field label={kind === 'catch_all' ? 'Fallback mailbox' : 'Role mailbox'}>
            <Select value={mailboxId} onChange={(e) => setMailboxId(e.target.value)}>
              <option value="">Choose…</option>
              {mbQ.data?.map((m) => <option key={m.id} value={m.id}>{m.address}</option>)}
            </Select>
          </Field>
        )}
        {(kind === 'group' || kind === 'distribution') && (
          <Field label="Members" hint={kind === 'group' ? 'member mailboxes' : 'external addresses, comma-separated'}>
            <div className="flex gap-2">
              {kind === 'group' ? (
                <Select value={memberInput} onChange={(e) => { if (e.target.value && !members.includes(e.target.value)) setMembers([...members, e.target.value]); setMemberInput(''); }}>
                  <option value="">Add mailbox…</option>
                  {mbQ.data?.filter((m) => !members.includes(m.id)).map((m) => <option key={m.id} value={m.id}>{m.address}</option>)}
                </Select>
              ) : (
                <Input value={memberInput} onChange={(e) => setMemberInput(e.target.value)} placeholder="someone@example.com" />
              )}
              {kind === 'distribution' && (
                <Button variant="ghost" onClick={() => { if (memberInput.includes('@')) { setMembers([...members, memberInput.trim()]); setMemberInput(''); } }}>Add</Button>
              )}
            </div>
          </Field>
        )}
        <div className="md:col-span-2 text-xs text-ink-soft">
          {members.length > 0 && <>Members: {members.join(', ')} <button className="underline" onClick={() => setMembers([])}>clear</button></>}
        </div>
        <div className="md:col-span-2 flex justify-end">
          <Button
            variant="primary"
            disabled={!local || !domainId || (kind === 'role' || kind === 'catch_all' ? !mailboxId : (kind === 'group' || kind === 'distribution') && members.length === 0)}
            onClick={() => create.mutate()}
            loading={create.isPending}
          >
            Create
          </Button>
        </div>
      </div>
    </Panel>
  );
}

async function apiOrgListAddresses(): Promise<OrgAddressRow[]> {
  const { request } = await import('@/lib/apiCore');
  const r = await request<{ addresses: OrgAddressRow[] }>('/addresses')
  return r.addresses
}

// ---- Company signature templates ----

const SIG_FIELDS = ['{{first_name}}', '{{last_name}}', '{{email}}', '{{title}}', '{{department}}', '{{org}}', '{{phone}}'];

function SignaturesSection() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['sig-templates'], queryFn: () => api.org.sigTemplates() });
  const [name, setName] = useState('');
  const [body, setBody] = useState('{{first_name}} {{last_name}}\n{{title}} | {{org}}');
  const [locked, setLocked] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const policyQ = useQuery({ queryKey: ['sig-templates'], queryFn: () => api.org.sigTemplates(), select: (r) => r.policy });

  const create = useMutation({
    mutationFn: () => api.org.createSigTemplate(name, body, q.data?.templates.length === 0, locked),
    onSuccess: () => { toast('success', 'Template saved'); qc.invalidateQueries({ queryKey: ['sig-templates'] }); setName(''); },
    onError: (e) => toast('error', 'Save failed', errorMessage(e)),
  });
  const resolve = useMutation({
    mutationFn: (id: string) => api.org.resolveSigTemplate(id),
    onSuccess: (r) => setPreview(r.rendered),
    onError: (e) => toast('error', 'Preview failed', errorMessage(e)),
  });
  const setPolicy = useMutation({
    mutationFn: (policy: 'off' | 'default' | 'enforced') => api.org.setSignaturePolicy(policy),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['sig-templates'] }),
    onError: (e) => toast('error', 'Failed', errorMessage(e)),
  });
  const del = useMutation({
    mutationFn: (id: string) => api.org.deleteSigTemplate(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['sig-templates'] }),
    onError: (e) => toast('error', 'Delete failed', errorMessage(e)),
  });

  return (
    <div className="space-y-4">
      <Panel title="Company signature policy">
        <p className="text-xs text-ink-soft">
          <b>off</b> — users manage their own signatures. <b>default</b> — the composer pre-fills the default template.{' '}
          <b>enforced</b> — every signature must carry the company template (server-checked).
        </p>
        <div className="flex gap-1">
          {(['off', 'default', 'enforced'] as const).map((p) => (
            <button key={p} type="button" onClick={() => setPolicy.mutate(p)}
              className={`text-xs px-2 py-1 rounded ${policyQ.data === p ? 'bg-accent text-white' : 'bg-canvas text-ink-soft'}`}>
              {p}
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="Templates">
        <div className="space-y-2">
          {q.data?.templates.map((t) => (
            <div key={t.id} className="border border-line rounded p-3 text-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium">{t.name}{t.is_default && <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-accent/10 text-accent">default</span>}{t.locked && <span className="ml-1 text-xs px-1.5 py-0.5 rounded bg-warning/10 text-warning">locked</span>}</span>
                <div className="flex gap-1">
                  <Button variant="ghost" onClick={() => resolve.mutate(t.id)}>Preview</Button>
                  <Button variant="ghost" onClick={() => del.mutate(t.id)}>Delete</Button>
                </div>
              </div>
              <pre className="text-xs bg-canvas rounded p-2 whitespace-pre-wrap">{t.body}</pre>
              <p className="text-xs text-ink-mute">fields: {t.fields.join(', ')}</p>
            </div>
          ))}
        </div>
        <div className="border-t border-line pt-3 space-y-2">
          <div className="flex flex-wrap gap-1">
            {SIG_FIELDS.map((f) => (
              <button key={f} type="button" className="text-xs px-2 py-1 rounded bg-canvas text-ink-soft" onClick={() => setBody(body + ' ' + f)}>{f}</button>
            ))}
          </div>
          <Field label="New template"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Standard signature" /></Field>
          <Textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} />
          <label className="flex items-center gap-2 text-xs text-ink-soft">
            <input type="checkbox" checked={locked} onChange={(e) => setLocked(e.target.checked)} /> Locked (users cannot edit the body)
          </label>
          {preview && <div className="bg-canvas rounded p-2 text-sm"><span className="text-ink-mute text-xs block mb-1">Rendered for you:</span>{preview}</div>}
          <div className="flex justify-end">
            <Button variant="primary" disabled={!name || !body} onClick={() => create.mutate()} loading={create.isPending}>Save template</Button>
          </div>
        </div>
      </Panel>
    </div>
  );
}

// ---- Audit ----

function AuditSection() {
  const q = useQuery({ queryKey: ['org-audit'], queryFn: () => api.org.orgAudit(), refetchInterval: 30_000 });
  return (
    <Panel title="Audit trail">
      {q.isLoading && <Skeleton className="h-24 w-full" />}
      <div className="space-y-1">
        {q.data?.slice(0, 100).map((e: OrgAuditEvent) => (
          <div key={e.id} className="flex items-center justify-between text-sm border-b border-line py-1 gap-3">
            <div className="min-w-0">
              <span className="font-mono text-xs text-accent">{e.action}</span>
              <span className="text-ink-soft ml-2">{e.actor}</span>
              <span className="text-ink-mute ml-2 text-xs truncate">{e.target}</span>
            </div>
            <span className="text-ink-mute text-xs whitespace-nowrap">{new Date(e.created_at).toLocaleString('en-ZA')}</span>
          </div>
        ))}
        {q.data?.length === 0 && <p className="text-sm text-ink-soft">No audit events yet.</p>}
      </div>
    </Panel>
  );
}

// ---- DSAR ----

function DsarSection() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['dsar'], queryFn: () => api.org.dsar() });
  const [kind, setKind] = useState('access');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const create = useMutation({
    mutationFn: () => api.org.createDSAR(kind, email, notes),
    onSuccess: () => { toast('success', 'Request logged — due in 30 days'); qc.invalidateQueries({ queryKey: ['dsar'] }); setEmail(''); setNotes(''); },
    onError: (e) => toast('error', 'Failed', errorMessage(e)),
  });
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.org.setDSARStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['dsar'] }),
    onError: (e) => toast('error', 'Failed', errorMessage(e)),
  });
  const tone = (d: DsarItem) => d.status === 'received' ? 'bg-warning/10 text-warning' : d.status === 'in_progress' ? 'bg-info/10 text-info' : d.status === 'completed' ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger';
  return (
    <div className="space-y-4">
      <Panel title="Data subject requests (POPIA)">
        <div className="space-y-2">
          {q.data?.map((d) => (
            <div key={d.id} className="border border-line rounded p-3 text-sm flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className={`text-xs px-2 py-0.5 rounded ${tone(d)}`}>{d.status.replace('_', ' ')}</span>
                <span className="font-medium ml-2">{d.kind}</span>
                <span className="text-ink-soft ml-2">{d.subject_email}</span>
                <span className="text-ink-mute ml-2 text-xs">due {new Date(d.due_at).toLocaleDateString('en-ZA')}</span>
              </div>
              <div className="flex gap-1">
                {d.status !== 'in_progress' && d.status !== 'completed' && <Button variant="ghost" onClick={() => setStatus.mutate({ id: d.id, status: 'in_progress' })}>Start</Button>}
                {d.status !== 'completed' && <Button variant="ghost" onClick={() => setStatus.mutate({ id: d.id, status: 'completed' })}>Complete</Button>}
                {d.status !== 'rejected' && d.status !== 'completed' && <Button variant="ghost" onClick={() => setStatus.mutate({ id: d.id, status: 'rejected' })}>Reject</Button>}
              </div>
            </div>
          ))}
          {q.data?.length === 0 && <p className="text-sm text-ink-soft">No data subject requests logged.</p>}
        </div>
        <div className="grid md:grid-cols-4 gap-3 border-t border-line pt-3 items-end">
          <Field label="Kind">
            <Select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="access">access</option><option value="correction">correction</option><option value="erasure">erasure</option>
            </Select>
          </Field>
          <Field label="Subject e-mail"><Input value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Notes"><Input value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          <Button variant="primary" disabled={!email.includes('@')} onClick={() => create.mutate()} loading={create.isPending}>Log request</Button>
        </div>
      </Panel>
    </div>
  );
}
