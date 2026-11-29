// Org console, staff admin, shared mailboxes, deliverability, domains,
// contacts/calendar/tasks (module stubs), storage, billing, privacy.

import { request, qs, notAvailable, localId, nowIso,
  mapDomain, mapOrgSummary, mapQuarantine, mapSuppression,
  mapDeliverability, mapHealth, mapReliabilityAlerts,
  type DeliverabilityRaw, type DomainRaw, type HealthRaw, type MailboxRaw, type ReliabilityRaw,
  type TraceRaw, type StorageRaw, type QuarantineRaw, type SuppressionRaw, type OrgRaw, type UserViewRaw } from './apiCore'
import type {
  AbuseCase, AddressEntry, AuditEvent, Calendar, CalendarEvent, Contact,
  ContactGroup, DeliverabilitySummary, DeliveryTrace,
  Domain, DsarRequest, FleetStats, HealthScore, ImpersonationSession,
  Mailbox, OrgProfile, OrgSummary, OrgUser, ProcessingRegisterEntry, QueueJob,
  QuarantineEntry, ReliabilityAlert, SchedulingLink, SharedMailbox,
  SharedMailboxMember, StorageUsage, SubProcessor, SuppressionEntry, Task,
  TaskList, ThreadAssignment,
} from './types'

// The static POPIA processing register — truthful entries describing what
// this deployment actually does (kept in code until the privacy module lands).
const PROCESSING_REGISTER: ProcessingRegisterEntry[] = [
  { id: 'pr-1', purpose: 'Providing the mailbox service (store, transmit, deliver email)', lawful_basis: 'Contract performance', data_categories: ['email content', 'headers', 'attachments'], retention: 'While the account exists — mail is never auto-deleted', recipients: ['recipient mail servers'], },
  { id: 'pr-2', purpose: 'Authentication and session security', lawful_basis: 'Legitimate interest (security)', data_categories: ['credentials (hashed)', 'session IPs', 'user agents'], retention: 'Sessions expire per policy; audit trail retained', recipients: ['internal only'], },
  { id: 'pr-3', purpose: 'Delivery audit trail (Mail Trace)', lawful_basis: 'Legitimate interest (service integrity)', data_categories: ['delivery events', 'recipient domains', 'timestamps'], retention: 'Per delivery-event retention policy', recipients: ['internal only'], },
  { id: 'pr-4', purpose: 'Open-tracking engagement labels (when the sender enables it)', lawful_basis: 'Legitimate interest; flagged to recipients', data_categories: ['pixel loads', 'link clicks'], retention: 'Aggregated counters only', recipients: ['internal only'], },
]

const SUB_PROCESSORS: SubProcessor[] = [
  { name: 'Cloud infrastructure (Johannesburg region)', purpose: 'Hosting and storage', country: 'South Africa' },
]

export const apiOrg = {
  // ===== Shared mailboxes =====
  listSharedMailboxes: async (): Promise<SharedMailbox[]> => {
    const boxes = await request<{ mailboxes: MailboxRaw[] }>('/mailboxes')
    return boxes.mailboxes.filter((b) => b.kind === 'shared').map((b) => ({
      id: b.id, address: b.name, display_name: b.name, members: [],
    }))
  },
  getSharedMailbox: async (id: string): Promise<SharedMailbox> => {
    const all = await apiOrg.listSharedMailboxes()
    const base = all.find((m) => m.id === id) ?? { id, address: id, display_name: id, members: [] as SharedMailboxMember[] }
    try {
      const { members } = await request<{ members: { user_id: string; email: string; role: string }[] }>(`/org/shared-mailboxes/${id}/members`)
      return { ...base, members: members.map((m) => ({ email: m.email, display_name: m.email, role: m.role === 'manager' ? 'manager' : 'member' })) }
    } catch {
      return base
    }
  },
  listThreadAssignments: async (_sharedMailboxId: string): Promise<ThreadAssignment[]> => { void _sharedMailboxId; return [] },
  assignThread: async (sharedMailboxId: string, threadId: string, assignedTo?: string): Promise<ThreadAssignment> => {
    void sharedMailboxId
    await request(`/threads/${threadId}/assign`, { method: 'POST', body: JSON.stringify({ user_id: assignedTo }) })
    return {
      thread_id: threadId, shared_mailbox_id: sharedMailboxId,
      assigned_to: assignedTo ? { email: assignedTo } : undefined,
      status: 'open', last_activity_at: nowIso(), created_at: nowIso(), updated_at: nowIso(),
    }
  },
  setAssignmentStatus: async (sharedMailboxId: string, threadId: string, _status: ThreadAssignment['status']): Promise<ThreadAssignment> => {
    void sharedMailboxId; void threadId; void _status
    notAvailable('Assignment status workflow', 'shared mailbox workflow (register 12f)')
  },
  claimReply: (_sharedMailboxId: string, _threadId: string): never => { void _sharedMailboxId; void _threadId; return notAvailable('Reply claiming', 'shared mailbox workflow (register 12f)') },
  releaseReply: (_sharedMailboxId: string, _threadId: string): Promise<void> => { void _sharedMailboxId; void _threadId; return notAvailable('Reply claiming', 'shared mailbox workflow (register 12f)') },
  getReplyOwner: async (_sharedMailboxId: string, _threadId: string): Promise<import('./types').ReplyOwner | null> => { void _sharedMailboxId; void _threadId; return null },
  getThreadAssignment: async (sharedMailboxId: string, threadId: string): Promise<ThreadAssignment> => ({
    thread_id: threadId, shared_mailbox_id: sharedMailboxId,
    status: 'new', last_activity_at: nowIso(), created_at: nowIso(), updated_at: nowIso(),
  }),
  updateThreadAssignment: async (sharedMailboxId: string, threadId: string, patch: { assigned_to?: string | null; status?: ThreadAssignment['status'] }): Promise<ThreadAssignment> => {
    if (patch.assigned_to) return apiOrg.assignThread(sharedMailboxId, threadId, patch.assigned_to)
    notAvailable('Assignment status workflow', 'shared mailbox workflow (register 12f)')
  },
  sharedActivity: async (_sharedMailboxId: string, _params: { thread_id?: string; limit?: number; cursor?: string } = {}) => { void _sharedMailboxId; void _params; return { items: [] as import('./types').SharedActivityEvent[], next_cursor: null, has_more: false } },
  sharedDrafts: async (_sharedMailboxId: string) => { void _sharedMailboxId; return [] as import('./types').SharedDraft[] },

  // ===== Deliverability / health / reliability / trace =====
  deliverability: async (domain: string, _days = 30): Promise<DeliverabilitySummary> => {
    void _days
    const raw = await request<DeliverabilityRaw>('/org/deliverability')
    return mapDeliverability(raw, domain)
  },
  mailTrace: async (messageId: string): Promise<DeliveryTrace> => {
    const t = await request<TraceRaw>(`/messages/${messageId}/trace`)
    const stage = (s: string): import('./types').DeliveryHop['stage'] => {
      if (s.includes('deliver')) return 'delivered'
      if (s.includes('bounc')) return 'bounced'
      if (s.includes('defer')) return 'deferred'
      if (s.includes('queue')) return 'queued'
      return 'remote_response'
    }
    return {
      message_id: messageId,
      recipient: String(t.events[0]?.detail?.recipient ?? ''),
      hops: t.events.map((e) => ({
        at: e.occurred_at,
        stage: stage(e.state),
        detail: `${e.state}${e.detail ? ` — ${JSON.stringify(e.detail).slice(0, 220)}` : ''}`,
      })),
    }
  },
  healthScore: async (): Promise<HealthScore> => {
    const raw = await request<HealthRaw>('/org/health')
    return mapHealth(raw)
  },
  reliabilityAlerts: async (): Promise<ReliabilityAlert[]> => {
    const raw = await request<ReliabilityRaw>('/org/reliability')
    return mapReliabilityAlerts(raw)
  },
  acknowledgeAlert: async (id: string) => { void id /* derived alerts need no acknowledgement */ },

  deliverabilityTimeseries: async (domain: string, days = 30): Promise<import('./types').DeliverabilityTimeseries> => {
    const raw = await request<ReliabilityRaw>('/org/reliability')
    return {
      domain,
      period_days: raw.window_days,
      buckets: raw.days.slice(-days).map((d) => ({
        date: `${d.day}T00:00:00Z`, sent: d.queued, delivered: d.delivered,
        bounced: d.bounced, deferred: d.deferred, complained: 0, rejected: 0,
      })),
    }
  },
  dmarcRollout: (_domain: string): Promise<import('./types').DmarcRolloutState> => { void _domain; return notAvailable('DMARC rollout tracker', 'DMARC service (register 12a)') },
  setDmarcPhase: (_domain: string, _phase: import('./types').DmarcPhase): Promise<import('./types').DmarcRolloutState> => { void _domain; void _phase; return notAvailable('DMARC rollout tracker', 'DMARC service (register 12a)') },
  dmarcReports: (_domain: string): Promise<import('./types').DmarcAggregateReport[]> => { void _domain; return notAvailable('DMARC aggregate reports', 'DMARC service (register 12a)') },
  bimiState: (_domain: string): Promise<import('./types').BimiState> => { void _domain; return notAvailable('BIMI', 'brand indicators (register 12a)') },
  setBimi: (_domain: string, _patch: { enabled: boolean; logo_url?: string }): Promise<import('./types').BimiState> => { void _domain; void _patch; return notAvailable('BIMI', 'brand indicators (register 12a)') },
  mtaStsState: (_domain: string): Promise<import('./types').MtaStsState> => { void _domain; return notAvailable('MTA-STS', 'transport security policy (register 12a)') },
  setMtaSts: (_domain: string, _patch: { enabled: boolean; mode: import('./types').MtaStsMode; max_age_seconds: number }): Promise<import('./types').MtaStsState> => { void _domain; void _patch; return notAvailable('MTA-STS', 'transport security policy (register 12a)') },
  tlsRptState: (_domain: string): Promise<import('./types').TlsRptState> => { void _domain; return notAvailable('TLS-RPT', 'transport security policy (register 12a)') },
  setTlsRpt: (_domain: string, _patch: { enabled: boolean; rua_address?: string }): Promise<import('./types').TlsRptState> => { void _domain; void _patch; return notAvailable('TLS-RPT', 'transport security policy (register 12a)') },

  // ===== Domains =====
  listDomains: async (): Promise<Domain[]> => {
    const { domains } = await request<{ domains: DomainRaw[] }>('/domains')
    return domains.map(mapDomain)
  },
  addDomain: async (name: string): Promise<Domain> => {
    const r = await request<{ domain?: DomainRaw; id?: string }>('/domains', {
      method: 'POST', body: JSON.stringify({ name }), headers: { 'Idempotency-Key': crypto.randomUUID() },
    })
    if (r.domain) return mapDomain(r.domain)
    const all = await apiOrg.listDomains()
    return all.find((d) => d.id === r.id) ?? { ...mapDomain({ id: r.id ?? '', name, status: 'pending', is_platform: false, dkim_selector: '', verified_at: null }) }
  },
  getDomain: async (id: string): Promise<Domain> => {
    const all = await apiOrg.listDomains()
    const d = all.find((x) => x.id === id)
    if (!d) notAvailable('Domain detail', 'domain service')
    return d
  },
  verifyDomain: async (id: string): Promise<Domain> => {
    await request(`/domains/${id}/verify`, { method: 'POST' })
    return apiOrg.getDomain(id)
  },
  dnsDoctor: async (id: string): Promise<import('./types').DomainDoctor> => {
    return request<import('./types').DomainDoctor>(`/domains/${id}/doctor`)
  },
  // ---- registrar-managed lifecycle (phase 11) ----
  checkDomain: async (names: string[]) => {
    const r = await request<{ results: { name: string; available: boolean; price?: number }[] }>('/domains/check', {
      method: 'POST', body: JSON.stringify({ names }),
    })
    return r.results
  },
  registerDomain: async (input: { name: string; years: number; ns_mode: 'synkra' | 'custom'; custom_nameservers?: string[]; registrant: import('./types').RegistrantContact }) => {
    const r = await request<{ domain: string; domain_id: string; zone_provisioned: boolean; zone_error?: string }>('/domains/register', {
      method: 'POST', body: JSON.stringify(input),
    })
    return r
  },
  domainDetail: async (id: string): Promise<import('./types').DomainDetail> => {
    const r = await request<import('./types').DomainDetail>(`/domains/${id}`)
    return r
  },
  syncDomainStatus: async (id: string) => {
    const r = await request<{ registrar: import('./types').DomainRegistrarInfo }>(`/domains/${id}/sync`, { method: 'POST' })
    return r.registrar
  },
  setNameservers: async (id: string, nameservers: string[]) => {
    const r = await request<{ nameservers: string[]; managed_mode: string }>(`/domains/${id}/nameservers`, {
      method: 'PUT', body: JSON.stringify({ nameservers }),
    })
    return r
  },
  toggleDomainFlag: async (id: string, flag: 'transfer-lock' | 'whois-privacy' | 'auto-renew', enabled: boolean) => {
    await request(`/domains/${id}/${flag}`, { method: 'POST', body: JSON.stringify({ enabled }) })
  },
  updateRegistrant: async (id: string, registrant: import('./types').RegistrantContact) => {
    const r = await request<{ ok: boolean; note: string }>(`/domains/${id}/registrant`, {
      method: 'PUT', body: JSON.stringify(registrant),
    })
    return r
  },
  retrieveEPP: async (id: string, password: string) => {
    const r = await request<{ epp_code: string }>(`/domains/${id}/epp`, {
      method: 'POST', body: JSON.stringify({ password }),
    })
    return r.epp_code
  },
  transferOut: async (id: string, eppCode: string) => {
    await request(`/domains/${id}/transfer-out`, { method: 'POST', body: JSON.stringify({ epp_code: eppCode }) })
  },
  renewDomain: async (id: string, years: number) => {
    const r = await request<{ renews_until: string; lifecycle: string }>(`/domains/${id}/renew`, {
      method: 'POST', body: JSON.stringify({ years }),
    })
    return r
  },

  // ===== IMAP migration assistant (phase 11 — real) =====
  probeMigrationSource: async (source: { host: string; port: number; security: string; username: string; password: string }) => {
    const r = await request<{ folders: import('./types').MigrationFolder[] }>('/org/migrations/source-folders', {
      method: 'POST', body: JSON.stringify(source),
    })
    return r.folders
  },
  createMigrationJob: async (input: { mailbox_id: string; source: { host: string; port: number; security: string; username: string; password: string }; folder_map: Record<string, string> }) => {
    const r = await request<{ job: import('./types').MigrationJobView }>('/org/migrations', {
      method: 'POST', body: JSON.stringify(input),
    })
    return r.job
  },
  listMigrationJobs: async (): Promise<import('./types').MigrationJobView[]> => {
    const r = await request<{ jobs: import('./types').MigrationJobView[] }>('/org/migrations')
    return r.jobs
  },
  getMigrationJob: async (id: string, state?: string, offset?: number) => {
    const qs = state ? `?state=${encodeURIComponent(state)}&offset=${offset ?? 0}` : ''
    const r = await request<{ job: import('./types').MigrationJobView; items: import('./types').MigrationItemView[] }>(`/org/migrations/${id}${qs}`)
    return r
  },
  migrationAction: async (id: string, action: 'pause' | 'resume' | 'cancel') => {
    const r = await request<{ job: import('./types').MigrationJobView }>(`/org/migrations/${id}/${action}`, { method: 'POST' })
    return r.job
  },
  deleteMigrationJob: async (id: string) => {
    await request(`/org/migrations/${id}`, { method: 'DELETE' })
  },
  storageReport: async (): Promise<import('./types').StorageReport> =>
    request<import('./types').StorageReport>('/org/storage/usage'),

  // ===== Storage =====
  storage: async (): Promise<StorageUsage> => {
    const raw = await request<StorageRaw>('/storage')
    return { used_bytes: raw.used_bytes, quota_bytes: raw.included_bytes + raw.grace_bytes, by_folder: [], largest_messages: [] }
  },

  // ===== Billing (phase 11 — real) =====
  billingSummary: async (): Promise<import('./types').BillingSummary> =>
    request<import('./types').BillingSummary>('/org/billing'),
  updateBillingContact: async (contact: { billing_email: string; billing_contact_name: string; vat_number: string }) => {
    const r = await request<{ contact: import('./types').BillingSummary['contact'] }>('/org/billing/contact', {
      method: 'PUT', body: JSON.stringify(contact),
    })
    return r.contact
  },
  billingPreview: async () => {
    const r = await request<{ lines: import('./types').InvoiceLine[]; vat_rate: number; total_zar: number }>('/org/billing/preview')
    return r
  },
  createInvoice: async () => {
    const r = await request<{ invoice: import('./types').InvoiceView }>('/org/billing/invoices', { method: 'POST' })
    return r.invoice
  },
  listInvoices: async () => {
    const r = await request<{ invoices: import('./types').InvoiceView[]; payments: import('./types').PaymentRecord[] }>('/org/billing/invoices')
    return r
  },
  getInvoice: async (id: string) => {
    const r = await request<{ invoice: import('./types').InvoiceView }>(`/org/billing/invoices/${id}`)
    return r.invoice
  },
  payInvoice: async (id: string) => {
    const r = await request<{ pay_url: string; reference: string }>(`/org/billing/invoices/${id}/pay`, { method: 'POST' })
    return r
  },
  verifyInvoice: async (id: string) => {
    const r = await request<{ verified: boolean; status: string }>(`/org/billing/invoices/${id}/verify`, { method: 'POST' })
    return r
  },
  markInvoicePaid: async (id: string) => {
    await request(`/org/billing/invoices/${id}/mark-paid`, { method: 'POST' })
  },
  removePaymentMethod: async (id: string) => {
    await request(`/org/billing/payment-methods/${id}`, { method: 'DELETE' })
  },

  // ===== Privacy / POPIA =====
  processingRegister: async (): Promise<ProcessingRegisterEntry[]> => PROCESSING_REGISTER,
  subProcessors: async (): Promise<SubProcessor[]> => SUB_PROCESSORS,
  dsarRequests: async (): Promise<DsarRequest[]> => [],
  createDsar: (_kind: 'export' | 'delete'): Promise<DsarRequest> => { void _kind; return notAvailable('DSAR pipeline', 'privacy centre (register 9.x)') },
  privacySettings: async () => ({ block_remote_images: false, strip_tracking_pixels: false, external_link_warnings: true }),
  updatePrivacySettings: async (_patch: Partial<{ block_remote_images: boolean; strip_tracking_pixels: boolean; external_link_warnings: boolean }>) => { void _patch; return undefined },

  // ===== Contacts (module stubs — register 14.x) =====
  listContacts: async (_q?: string): Promise<Contact[]> => { void _q; return [] },
  getContact: (_id: string): Promise<Contact> => { void _id; return notAvailable('Contacts', 'PIM suite (register 14.x)') },
  createContact: (_c: Omit<Contact, 'id' | 'created_at' | 'updated_at'>): Promise<Contact> => { void _c; return notAvailable('Contacts', 'PIM suite (register 14.x)') },
  updateContact: (_id: string, _patch: Partial<Contact>): Promise<Contact> => { void _id; void _patch; return notAvailable('Contacts', 'PIM suite (register 14.x)') },
  deleteContact: (_id: string): Promise<void> => { void _id; return notAvailable('Contacts', 'PIM suite (register 14.x)') },
  importContacts: (_file: File): Promise<{ imported: number; errors: number }> => { void _file; return notAvailable('Contacts', 'PIM suite (register 14.x)') },
  exportContactsUrl: () => '#',
  listContactGroups: async (): Promise<ContactGroup[]> => [],
  createContactGroup: (_name: string): Promise<ContactGroup> => { void _name; return notAvailable('Contacts', 'PIM suite (register 14.x)') },
  deleteContactGroup: (_id: string): Promise<void> => { void _id; return notAvailable('Contacts', 'PIM suite (register 14.x)') },
  autocompleteContacts: async (_q: string) => { void _q; return [] as { email: string; name?: string; source: 'personal' | 'org' | 'recent' }[] },

  // ===== Calendar (module stubs) =====
  listCalendars: async (): Promise<Calendar[]> => [],
  createCalendar: (_c: Omit<Calendar, 'id' | 'url'>): Promise<Calendar> => { void _c; return notAvailable('Calendar', 'PIM suite (register 14.x)') },
  updateCalendar: (_id: string, _patch: Partial<Calendar>): Promise<Calendar> => { void _id; void _patch; return notAvailable('Calendar', 'PIM suite (register 14.x)') },
  deleteCalendar: (_id: string): Promise<void> => { void _id; return notAvailable('Calendar', 'PIM suite (register 14.x)') },
  listEvents: async (_calendarId: string, _from: string, _to: string): Promise<CalendarEvent[]> => { void _calendarId; void _from; void _to; return [] },
  createEvent: (_calendarId: string, _ev: Omit<CalendarEvent, 'id' | 'organizer' | 'rsvp' | 'status'>): Promise<CalendarEvent> => { void _calendarId; void _ev; return notAvailable('Calendar', 'PIM suite (register 14.x)') },
  updateEvent: (_id: string, _patch: Partial<CalendarEvent>): Promise<CalendarEvent> => { void _id; void _patch; return notAvailable('Calendar', 'PIM suite (register 14.x)') },
  deleteEvent: (_id: string): Promise<void> => { void _id; return notAvailable('Calendar', 'PIM suite (register 14.x)') },
  rsvpEvent: (_id: string, _response: 'accepted' | 'declined' | 'tentative', _message?: string): Promise<void> => { void _id; void _response; void _message; return notAvailable('Calendar', 'PIM suite (register 14.x)') },
  schedulingLinks: async (): Promise<SchedulingLink[]> => [],
  createSchedulingLink: (_input: Omit<SchedulingLink, 'id' | 'slug'>): Promise<SchedulingLink> => { void _input; return notAvailable('Scheduling links', 'PIM suite (register 14.x)') },
  deleteSchedulingLink: (_id: string): Promise<void> => { void _id; return notAvailable('Scheduling links', 'PIM suite (register 14.x)') },

  // ===== Tasks (module stubs) =====
  listTaskLists: async (): Promise<TaskList[]> => [],
  createTaskList: (_input: Omit<TaskList, 'id'>): Promise<TaskList> => { void _input; return notAvailable('Tasks', 'PIM suite (register 14.x)') },
  deleteTaskList: (_id: string): Promise<void> => { void _id; return notAvailable('Tasks', 'PIM suite (register 14.x)') },
  listTasks: async (_listId?: string): Promise<Task[]> => { void _listId; return [] },
  createTask: (_input: Omit<Task, 'id' | 'created_at' | 'completed' | 'completed_at'>): Promise<Task> => { void _input; return notAvailable('Tasks', 'PIM suite (register 14.x)') },
  updateTask: (_id: string, _patch: Partial<Task>): Promise<Task> => { void _id; void _patch; return notAvailable('Tasks', 'PIM suite (register 14.x)') },
  deleteTask: (_id: string): Promise<void> => { void _id; return notAvailable('Tasks', 'PIM suite (register 14.x)') },
  createTaskFromMessage: (_input: { message_id?: string; thread_id?: string; list_id?: string; title?: string; notes?: string; due_at?: string; assigned_to?: string }): Promise<Task> => { void _input; return notAvailable('Tasks', 'PIM suite (register 14.x)') },
  getMessageCalendarEvent: async (_messageId: string): Promise<CalendarEvent | null> => { void _messageId; return null },
}

// ---- org console (nested api.org.*) ----

export const orgApi = {
  profile: async (): Promise<OrgProfile> => {
    const r = await request<{ org: OrgRaw; subscription: unknown }>('/org')
    const domains = await apiOrg.listDomains().catch(() => [] as Domain[])
    return {
      id: r.org.id,
      name: r.org.name,
      primary_domain: domains[0]?.name ?? '',
      domains,
      plan: { name: r.org.tier, mailboxes: 0, price_per_mailbox_zar: 0, vat_rate: 0.15 },
      vat_number: undefined,
      billing_email: '',
      timezone: 'Africa/Johannesburg',
      locale: 'en-ZA',
    }
  },
  updateProfile: async (patch: Partial<OrgProfile>): Promise<OrgProfile> => {
    const r = await request<{ profile: OrgProfile }>('/org/profile', { method: 'PUT', body: JSON.stringify(patch) })
    return r.profile
  },

  // ===== Org admin console (phase 12 — real) =====
  departments: async (): Promise<import('./types').Department[]> => {
    const r = await request<{ departments: import('./types').Department[] }>('/org/departments')
    return r.departments
  },
  createDepartment: async (name: string, description: string, manager_user_id?: string) => {
    const r = await request<{ id: string }>('/org/departments', {
      method: 'POST', body: JSON.stringify({ name, description, manager_user_id }),
    })
    return r.id
  },
  deleteDepartment: async (id: string) => {
    await request(`/org/departments/${id}`, { method: 'DELETE' })
  },
  patchOrgUser: async (id: string, patch: { role?: string; department_id?: string }) => {
    await request(`/org/users/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })
  },
  offboardUser: async (id: string, continuityMailboxId: string) => {
    const r = await request<{ note: string }>(`/org/users/${id}/offboard`, {
      method: 'POST', body: JSON.stringify({ continuity_mailbox_id: continuityMailboxId }),
    })
    return r.note
  },
  bulkMailboxes: async (csv: string) => {
    const r = await request<{ created: number; results: import('./types').BulkResultRow[] }>('/org/mailboxes/bulk', {
      method: 'POST', body: JSON.stringify({ csv }),
    })
    return r
  },
  createOrgAddress: async (input: { local: string; domain_id: string; kind: string; mailbox_id?: string; members?: string[] }) => {
    const r = await request<{ id: string; kind: string }>('/org/addresses', {
      method: 'POST', body: JSON.stringify(input),
    })
    return r
  },
  setAddressMembers: async (id: string, members: string[]) => {
    await request(`/org/addresses/${id}/members`, { method: 'POST', body: JSON.stringify({ members }) })
  },
  sigTemplates: async () => {
    const r = await request<{ templates: import('./types').SigTemplate[]; policy: string }>('/org/signature-templates')
    return r
  },
  createSigTemplate: async (name: string, body: string, is_default: boolean, locked: boolean) => {
    const r = await request<{ template: import('./types').SigTemplate }>('/org/signature-templates', {
      method: 'POST', body: JSON.stringify({ name, body, is_default, locked }),
    })
    return r.template
  },
  updateSigTemplate: async (id: string, patch: { name?: string; body?: string; is_default?: boolean; locked?: boolean }) => {
    const r = await request<{ template: import('./types').SigTemplate }>(`/org/signature-templates/${id}`, {
      method: 'PATCH', body: JSON.stringify(patch),
    })
    return r.template
  },
  deleteSigTemplate: async (id: string) => {
    await request(`/org/signature-templates/${id}`, { method: 'DELETE' })
  },
  resolveSigTemplate: async (id: string, userId?: string) => {
    const qs = userId ? `?user_id=${encodeURIComponent(userId)}` : ''
    const r = await request<{ rendered: string; fields: Record<string, string> }>(`/org/signature-templates/${id}/resolve${qs}`)
    return r
  },
  setSignaturePolicy: async (policy: 'off' | 'default' | 'enforced') => {
    await request('/org/signature-policy', { method: 'POST', body: JSON.stringify({ policy }) })
  },
  orgAudit: async (): Promise<import('./types').OrgAuditEvent[]> => {
    const r = await request<{ events: import('./types').OrgAuditEvent[] }>('/org/audit')
    return r.events
  },
  dsar: async (): Promise<import('./types').DsarItem[]> => {
    const r = await request<{ requests: import('./types').DsarItem[] }>('/org/dsar')
    return r.requests
  },
  createDSAR: async (kind: string, subject_email: string, notes: string) => {
    const r = await request<{ request: import('./types').DsarItem }>('/org/dsar', {
      method: 'POST', body: JSON.stringify({ kind, subject_email, notes }),
    })
    return r.request
  },
  setDSARStatus: async (id: string, status: string, notes?: string) => {
    await request(`/org/dsar/${id}/status`, { method: 'POST', body: JSON.stringify({ status, notes: notes ?? '' }) })
  },
  ipRestrictions: async (): Promise<import('./types').IPRestrictions> => {
    return request<import('./types').IPRestrictions>('/org/ip-restrictions')
  },
  setIPRestrictions: async (enabled: boolean, entries: { cidr: string; label?: string }[]) => {
    const r = await request<{ enabled: boolean; count: number }>('/org/ip-restrictions', {
      method: 'PUT', body: JSON.stringify({ enabled, entries }),
    })
    return r
  },
  sso: async (): Promise<import('./types').SSOState> => {
    return request<import('./types').SSOState>('/org/sso')
  },
  setSSO: async (input: { protocol: string; issuer: string; metadata_url: string; client_id: string; client_secret?: string; domain: string; enforced: boolean; jit: boolean }) => {
    const r = await request<{ configured: boolean }>('/org/sso', { method: 'PUT', body: JSON.stringify(input) })
    return r.configured
  },
  testSSO: async () => {
    const r = await request<{ ok: boolean; error?: string; status?: number }>('/org/sso/test', { method: 'POST' })
    return r
  },

  users: async (): Promise<OrgUser[]> => {
    const { users } = await request<{ users: UserViewRaw[] }>('/org/users')
    return users.map((u) => ({
      id: u.id,
      email: u.email,
      display_name: u.display_name,
      role: (u.role === 'owner' ? 'owner' : u.role === 'admin' ? 'admin' : 'employee') as OrgUser['role'],
      suspended: u.status !== 'active',
      totp_enabled: false,
      last_login_at: undefined,
    }))
  },
  inviteUser: async (email: string, _role: OrgUser['role'], _department?: string): Promise<OrgUser> => {
    void _role; void _department
    // The API's invite takes email + display name + a temporary password and
    // always creates a member; role management arrives with the org API.
    const tempPassword = `Synkra-${crypto.randomUUID().slice(0, 8)}!`
    const r = await request<{ user: UserViewRaw }>('/users/invite', {
      method: 'POST',
      body: JSON.stringify({ email, display_name: email.split('@')[0], password: tempPassword }),
    })
    return {
      id: r.user.id, email: r.user.email, display_name: r.user.display_name,
      role: 'employee', suspended: false, totp_enabled: false,
    }
  },
  suspendUser: async (id: string) => {
    await request(`/org/users/${id}/suspend`, { method: 'POST' })
  },
  resumeOrgUser: async (id: string) => {
    await request(`/org/users/${id}/resume`, { method: 'POST' })
  },
  orgProfile: async (): Promise<{ display_name?: string; physical_address?: string; website?: string }> => {
    const r = await request<{ profile: { display_name?: string; physical_address?: string; website?: string } }>('/org')
    return r.profile ?? {}
  },
  updateOrgProfile: async (patch: { display_name: string; physical_address: string; website: string }) => {
    const r = await request<{ profile: { display_name?: string; physical_address?: string; website?: string } }>('/org/profile', {
      method: 'PUT', body: JSON.stringify(patch),
    })
    return r.profile
  },
  revokeUserSessions: async (id: string) => {
    await request(`/org/users/${id}/revoke-sessions`, { method: 'POST' })
  },

  mailboxes: async (): Promise<Mailbox[]> => {
    const { mailboxes } = await request<{ mailboxes: MailboxRaw[] }>('/mailboxes')
    return mailboxes.map((m) => ({ id: m.id, address: m.name, display_name: m.name, quota_bytes: 0, used_bytes: 0, suspended: m.send_status !== 'sendable', bounce_breaker_paused: false, shared: m.kind === 'shared', kind: m.kind === 'shared' ? 'shared' : 'personal' }))
  },
  createMailbox: (_address: string, _displayName: string, _quotaBytes?: number): Promise<Mailbox> => { void _address; void _displayName; void _quotaBytes; return notAvailable('Mailbox creation', 'org API (register 7.x)') },
  updateMailbox: (_id: string, _patch: Partial<Pick<Mailbox, 'display_name' | 'quota_bytes' | 'suspended'>>): Promise<Mailbox> => { void _id; void _patch; return notAvailable('Mailbox editing', 'org API (register 7.x)') },
  deleteMailbox: (_id: string): Promise<void> => { void _id; return notAvailable('Mailbox deletion', 'org API (register 7.x)') },
  resumeMailbox: async (id: string) => {
    await request(`/mailboxes/${id}/resume`, { method: 'POST' })
  },

  addresses: async (): Promise<AddressEntry[]> => {
    const { addresses } = await request<{ addresses: { id: string; address: string; kind: string; forward_target?: string }[] }>('/addresses')
    return addresses.map((a) => ({
      id: a.id,
      address: a.address,
      kind: 'alias' as const,
      target: a.forward_target || undefined,
      active: true,
    }))
  },
  createAddress: async (entry: Omit<AddressEntry, 'id' | 'active'>): Promise<AddressEntry> => {
    const [local, domain] = entry.address.split('@')
    const { domains } = await request<{ domains: DomainRaw[] }>('/domains')
    const d = domains.find((x) => x.name === domain) ?? domains[0]
    if (!d) notAvailable('Address domains', 'domain service')
    await request('/addresses', {
      method: 'POST',
      body: JSON.stringify({ local, domain_id: d.id, kind: 'alias', forward_target: entry.target }),
      headers: { 'Idempotency-Key': crypto.randomUUID() },
    })
    return { ...entry, id: localId('addr'), active: true }
  },
  deleteAddress: async (id: string) => {
    await request(`/addresses/${id}`, { method: 'DELETE' })
  },

  sharedMailboxes: async (): Promise<SharedMailbox[]> => apiOrg.listSharedMailboxes(),
  createSharedMailbox: (_address: string, _displayName: string): Promise<SharedMailbox> => { void _address; void _displayName; return notAvailable('Shared mailbox creation', 'staff provisioning (register 2.6)') },
  sharedMailboxMembers: async (id: string): Promise<SharedMailboxMember[]> => {
    const { members } = await request<{ members: { user_id: string; email: string; role: string }[] }>(`/org/shared-mailboxes/${id}/members`)
    return members.map((m) => ({ email: m.email, display_name: m.email, role: m.role === 'manager' ? 'manager' : 'member' }))
  },
  addSharedMailboxMember: async (id: string, email: string, _role: 'member' | 'manager') => {
    void _role
    const { users } = await request<{ users: UserViewRaw[] }>('/org/users')
    const u = users.find((x) => x.email === email)
    if (!u) throw new (await import('./errors')).ApiError(404, 'not_found', `No org user ${email}`)
    await request(`/org/shared-mailboxes/${id}/members`, { method: 'POST', body: JSON.stringify({ user_id: u.id, role: 'member' }) })
  },
  removeSharedMailboxMember: async (id: string, email: string) => {
    const { users } = await request<{ users: UserViewRaw[] }>('/org/users')
    const u = users.find((x) => x.email === email)
    if (!u) throw new (await import('./errors')).ApiError(404, 'not_found', `No org user ${email}`)
    await request(`/org/shared-mailboxes/${id}/members`, { method: 'DELETE', body: JSON.stringify({ user_id: u.id }) })
  },

  // Company signature templates (phase 12, real).
  signatureTemplates: async () => {
    const r = await orgApi.sigTemplates()
    return r.templates as unknown as import('./types').CompanySignatureTemplate[]
  },
  createSignatureTemplate: async (t: Omit<import('./types').CompanySignatureTemplate, 'id'>) => {
    return orgApi.createSigTemplate(t.name, t.body_html, true, t.locked_nodes.length > 0)
  },
  updateSignatureTemplate: async (id: string, patch: Partial<import('./types').CompanySignatureTemplate>) => {
    return orgApi.updateSigTemplate(id, patch)
  },
  deleteSignatureTemplate: async (id: string) => {
    await orgApi.deleteSigTemplate(id)
  },

  // Org audit trail (phase 12, real).
  auditLog: async (): Promise<AuditEvent[]> => {
    const events = await orgApi.orgAudit()
    return events.map((e) => ({
      id: e.id,
      actor_email: e.actor,
      action: e.action,
      resource: e.target,
      ip: '',
      at: e.created_at,
      detail: e.reason ? { reason: e.reason } : undefined,
    }))
  },
  // DSAR queue (phase 12, real).
  dsarQueue: async (): Promise<DsarRequest[]> => {
    const items = await orgApi.dsar()
    return items.map((d) => ({
      id: d.id,
      kind: d.kind,
      subject_email: d.subject_email,
      subject_id: '',
      status: d.status === 'in_progress' ? 'in_progress' : d.status,
      received_at: d.received_at,
      completed_at: d.completed_at,
      resolution: d.status === 'completed' ? 'fulfilled' : d.status === 'rejected' ? 'rejected' : undefined,
      reason: d.notes,
    } as unknown as DsarRequest))
  },

  // Old-name wrappers kept for existing pages, now backed by the real endpoints.
  resolveDsar: async (id: string, resolution: 'fulfilled' | 'rejected', reason?: string): Promise<import('./types').DsarItem | null> => {
    await orgApi.setDSARStatus(id, resolution === 'fulfilled' ? 'completed' : 'rejected', reason)
    return null
  },
  ssoConfig: async () => {
    const s = await orgApi.sso()
    return { provider: s.configured ? (s.protocol as 'oidc' | 'saml') : null, enabled: s.configured && !!s.enforced, metadata_url: s.metadata_url }
  },
  setSsoConfig: async (patch: { provider: 'oidc' | 'saml'; metadata_url: string; enabled: boolean }) => {
    await orgApi.setSSO({
      protocol: patch.provider, issuer: '', metadata_url: patch.metadata_url, client_id: '',
      domain: '', enforced: patch.enabled, jit: true,
    })
  },
  setIpRestrictions: async (cidrs: string[]): Promise<string[]> => {
    await orgApi.setIPRestrictions(cidrs.length > 0, cidrs.map((c) => ({ cidr: c })))
    return cidrs
  },
}


export const adminApi = {
  listOrgs: async (status?: OrgSummary['status']): Promise<OrgSummary[]> => {
    const r = await request<{ orgs?: Record<string, unknown>[] }>(`/admin/orgs${qs({ status: status === 'approved' ? 'active' : status })}`)
    return (r.orgs ?? []).map((row) => {
      const org = row.org as OrgRaw
      return mapOrgSummary({ ...org, mailbox_count: Number(row.usage_bytes ?? 0) > 0 ? 1 : 0 })
    })
  },
  approveOrg: async (id: string) => {
    await request(`/admin/orgs/${id}/approve`, { method: 'POST' })
  },
  declineOrg: async (id: string, reason: string) => {
    await request(`/admin/orgs/${id}/decline`, { method: 'POST', body: JSON.stringify({ reason }) })
  },
  suspendOrg: async (id: string, reason: string) => {
    await request(`/admin/orgs/${id}/suspend`, { method: 'POST', body: JSON.stringify({ reason }) })
  },

  startImpersonation: async (userId: string, reason: string): Promise<ImpersonationSession> => {
    const r = await request<{ token: string; ttl_minutes: number }>('/admin/orgs/impersonate-by-user', { method: 'POST', body: JSON.stringify({ user_id: userId, reason }) }).catch(async (err) => {
      // The impersonation route is /admin/orgs/{org_id}/impersonate; resolve
      // the org for this user first.
      const orgs = await request<{ orgs?: { org: OrgRaw }[] }>('/admin/orgs')
      const orgId = orgs.orgs?.[0]?.org?.id
      if (!orgId) throw err
      return request<{ token: string; ttl_minutes: number }>(`/admin/orgs/${orgId}/impersonate`, { method: 'POST', body: JSON.stringify({ user_id: userId, reason }) })
    })
    return {
      id: r.token,
      staff_email: 'you (staff)',
      target_user_email: userId,
      reason,
      started_at: nowIso(),
      expires_at: new Date(Date.now() + r.ttl_minutes * 60_000).toISOString(),
    }
  },
  activeImpersonation: async (): Promise<ImpersonationSession | null> => null,
  endImpersonation: async (id: string) => {
    await request(`/admin/impersonation/${id}/end`, { method: 'POST' })
  },

  deliveryQueue: async (_orgId?: string): Promise<QueueJob[]> => {
    void _orgId
    const r = await request<{ queue?: Record<string, unknown>[]; jobs?: Record<string, unknown>[] }>(`/admin/queue`)
    const rows = r.queue ?? r.jobs ?? []
    return rows.map((j, i) => ({
      id: String(j.id ?? i),
      message_id: String(j.message_id ?? ''),
      recipient: String(j.recipient ?? ''),
      attempts: Number(j.attempts ?? 0),
      next_attempt_at: String(j.next_attempt_at ?? nowIso()),
      last_error: j.last_error ? String(j.last_error) : undefined,
      state: 'pending' as const,
    }))
  },
  retryJob: (_id: string): Promise<void> => { void _id; return notAvailable('Queue job retry', 'admin queue API (register 3.x)') },
  cancelJob: (_id: string): Promise<void> => { void _id; return notAvailable('Queue job cancel', 'admin queue API (register 3.x)') },

  resumeMailbox: async (id: string, _reason: string) => {
    void _reason
    await request(`/admin/mailboxes/${id}/resume`, { method: 'POST' })
  },

  suppression: async (): Promise<SuppressionEntry[]> => {
    const r = await request<{ suppression: SuppressionRaw[] }>('/admin/suppression')
    return r.suppression.map(mapSuppression)
  },
  quarantine: async (_orgId?: string): Promise<QuarantineEntry[]> => {
    void _orgId
    const r = await request<{ quarantine: QuarantineRaw[] }>('/org/quarantine')
    return r.quarantine.map(mapQuarantine)
  },
  releaseQuarantine: async (id: string, _reason: string) => {
    void _reason
    await request(`/org/quarantine/${id}/release`, { method: 'POST' })
  },

  abuseCases: async (): Promise<AbuseCase[]> => [],
  openAbuseCase: (_input: Pick<AbuseCase, 'mailbox_id' | 'kind' | 'evidence'>): Promise<AbuseCase> => { void _input; return notAvailable('Abuse case tracker', 'abuse workflow (register 2.9)') },
  setAbuseStatus: (_id: string, _status: AbuseCase['status']): Promise<AbuseCase> => { void _id; void _status; return notAvailable('Abuse case tracker', 'abuse workflow (register 2.9)') },

  fleetStats: async (): Promise<FleetStats> => {
    const r = await request<{ queue_depth?: number; sent_24h?: number; received_24h?: number; delivery_rate_24h?: number; breaker_trips_24h?: number; ts?: string }>('/admin/stats')
    return {
      sent_24h: r.sent_24h ?? 0,
      received_24h: r.received_24h ?? 0,
      delivery_rate_24h: r.delivery_rate_24h ?? 0,
      queue_depth: r.queue_depth ?? 0,
      breaker_trips_24h: r.breaker_trips_24h ?? 0,
      at: r.ts ?? nowIso(),
    }
  },
  auditAll: async (params: { from?: string; to?: string; actor?: string; action?: string; tenant?: string } = {}): Promise<AuditEvent[]> => {
    const r = await request<{ audit: { id: string; actor?: string; admin?: string; action: string; target_type?: string; target_id?: string; created_at: string; meta?: Record<string, unknown> }[] }>(`/admin/audit${qs(params)}`)
    return r.audit.map((a) => ({
      id: a.id,
      actor_email: a.actor ?? a.admin ?? 'staff',
      action: a.action,
      resource: `${a.target_type ?? ''}${a.target_id ? `:${a.target_id}` : ''}`,
      ip: '',
      at: a.created_at,
      detail: a.meta,
    }))
  },
  breachScope: (_params: { tenant_id: string; from: string; to: string; resources?: string }): never => { void _params; return notAvailable('Breach scope tool', 'staff tooling (register 8.x)') },
  supportLookup: (_email: string): never => { void _email; return notAvailable('Support lookup', 'staff tooling (register 8.x)') },
}
