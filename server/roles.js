// Who may do what. The server checks these on every request; the admin screens
// only use them to hide what a person cannot use.

export const ROLES = [
  { id: 'owner', label: 'Owner' },
  { id: 'admin', label: 'Admin' },
  { id: 'user', label: 'User' },
  { id: 'social', label: 'Social media' },
];
export const roleLabel = (id) => (ROLES.find((r) => r.id === id) || { label: id }).label;

const ALL = ['owner', 'admin', 'user', 'social'];
const STAFF = ['owner', 'admin'];

const PERMISSIONS = {
  'content.edit': ['owner', 'admin', 'user'],   // page text, menus, coaches, settings
  'content.photos': ALL,                        // the photo slots on pages
  'media.upload': ALL,
  'popup.draft': ALL,                           // create or change a pop-up; it waits for approval
  'popup.publish': STAFF,                       // approve, switch on, delete
  'instagram.refresh': ALL,
  'sites.manage': STAFF,
  'users.manage': STAFF,
  'audit.view': STAFF,
  'analytics.view': STAFF,
};

export const can = (role, permission) => !!(PERMISSIONS[permission] || []).includes(role);

// The owner manages everyone else; an admin manages only the roles below admin.
const MANAGES = { owner: ['admin', 'user', 'social'], admin: ['user', 'social'] };
export const canManage = (actorRole, targetRole) => (MANAGES[actorRole] || []).includes(targetRole);
export const assignable = (actorRole) => MANAGES[actorRole] || [];

// The table on the People screen: what each role can do. Cells: yes, no, draft (needs approval) or limited.
export const MATRIX = [
  { label: 'Edit page text, menus and coach profiles', cells: ['yes', 'yes', 'yes', 'no'] },
  { label: 'Change photos and banners', cells: ['yes', 'yes', 'yes', 'yes'] },
  { label: 'Create and edit pop-ups', cells: ['yes', 'yes', 'draft', 'draft'] },
  { label: 'Approve, switch on and delete pop-ups', cells: ['yes', 'yes', 'no', 'no'] },
  { label: 'Refresh the Instagram gallery', cells: ['yes', 'yes', 'yes', 'yes'] },
  { label: 'Add and change sites and technical settings', cells: ['yes', 'yes', 'no', 'no'] },
  { label: 'See analytics and the audit log', cells: ['yes', 'yes', 'no', 'no'] },
  { label: 'Invite and manage people', cells: ['yes', 'limited', 'no', 'no'] },
];

// Everything the admin screens need to know, for one role
export const permissionsFor = (role) => Object.fromEntries(Object.keys(PERMISSIONS).map((p) => [p, can(role, p)]));
