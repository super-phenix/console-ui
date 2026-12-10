// Seed data for the mock backend. Types are imported (type-only, erased at runtime) from the app so
// the fixtures break at `make mock-check` when the real models change.
import type { Organization, Project } from '../../src/app/99_shared/models/data/organization.ts';
import type { User } from '../../src/app/99_shared/models/data/user.ts';
import type { Group } from '../../src/app/99_shared/models/permissions/permission.ts';
import type { AZ } from '../../src/app/03_products/00_shared/models/product.model.ts';
import type { AuditEvent, AuditEventType } from '../../src/app/99_shared/services/audit-log.service.ts';

export const AZS: AZ[] = [
  { code: 'par1', name: 'Paris 1' },
  { code: 'fra1', name: 'Frankfurt 1' },
];

const projects: Project[] = [
  { id: 'proj-web', name: 'Website' },
  { id: 'proj-data', name: 'Data platform' },
];

export const USER: User = {
  id: 'user-1',
  firstname: 'Dev',
  lastname: 'Mock',
  email: 'dev@example.org',
  provider: 'mock',
  providerId: 'mock-1',
  inviteCode: 'MOCK-INVITE-CODE',
  personalOrg: [],
  guestOrg: [],
};

// Organizations reference a flat copy of the user, otherwise USER.personalOrg -> owner -> USER is circular.
const USER_REF: User = { ...USER };

const colleague: User = {
  ...USER,
  id: 'user-2',
  firstname: 'Ada',
  lastname: 'Lovelace',
  email: 'ada@example.org',
  inviteCode: 'ADA-CODE',
};

export const GROUPS: Group[] = [
  {
    id: 'grp-admin',
    name: 'Administrators',
    allProjects: true,
    projectIds: [],
    permissionSets: ['OrganizationAdmin', 'ProjectAdmin'],
    predefinedKey: 'admin',
  },
  { id: 'grp-dev', name: 'Developers', allProjects: false, projectIds: ['proj-web'], permissionSets: ['ProjectAdmin'] },
];

export const ORGANIZATIONS: Organization[] = [
  {
    id: 'org-acme',
    name: 'Acme Corp',
    ownerId: USER.id,
    owner: USER_REF,
    users: [
      { user: USER_REF, groups: ['grp-admin'], owner: true },
      { user: colleague, groups: ['grp-dev'] },
    ],
    projects,
    technicalContact: 'tech@acme.example',
    administrativeContact: 'admin@acme.example',
    billingContact: 'billing@acme.example',
  },
];

USER.personalOrg = ORGANIZATIONS;

export const PERMISSION_SETS: Record<string, string[]> = {
  organization: ['OrganizationAdmin'],
  project: ['ProjectAdmin'],
};

export const EVENT_TYPES: AuditEventType[] = [
  { eventType: 'project.create', resourceType: 'project', resourceLabel: 'Project', action: 'created' },
  { eventType: 'instance.create', resourceType: 'instance', resourceLabel: 'Instance', action: 'created' },
  { eventType: 'instance.delete', resourceType: 'instance', resourceLabel: 'Instance', action: 'deleted' },
  { eventType: 'user.login', resourceType: 'user', resourceLabel: 'User', action: 'logged in' },
];

export function auditEvents(count = 60): AuditEvent[] {
  const statuses = ['success', 'success', 'success', 'failed', 'attempted'] as const;
  return Array.from({ length: count }, (_, i) => {
    const type = EVENT_TYPES[i % EVENT_TYPES.length];
    return {
      id: `evt-${i}`,
      organizationId: 'org-acme',
      projectId: i % 2 ? 'proj-web' : 'proj-data',
      eventType: type.eventType,
      resourceType: type.resourceType,
      resourceId: `res-${i}`,
      userId: USER.id,
      userEmail: USER.email,
      authType: 'session',
      sourceIp: '203.0.113.' + ((i % 200) + 1),
      status: statuses[i % statuses.length],
      statusCode: 200,
      requestId: `req-${i}`,
      startedAt: new Date(Date.now() - i * 3_600_000),
    };
  });
}
