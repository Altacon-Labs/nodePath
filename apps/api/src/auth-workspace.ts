import {createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type WorkspaceRole = 'owner' | 'admin' | 'member' | 'viewer';
export type ApiKeyRole = 'admin' | 'member' | 'viewer';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string | null;
  createdAt: string;
}

export interface WorkspaceProject {
  id: string;
  ownerUserId: string;
  name: string;
  networkId: string;
  contractId: string | null;
  retentionWindowDays: number;
  rateLimitPerMin: number;
  createdAt: string;
  updatedAt: string;
  role?: WorkspaceRole;
}

export interface WorkspaceApiKeyMeta {
  id: string;
  projectId: string;
  createdByUserId: string;
  name: string;
  keyPrefix: string;
  role: ApiKeyRole;
  rateLimitPerMin: number;
  usageCount: number;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface AuthWorkspaceStore {
  createUser(input: {email: string; passwordHash: string; displayName?: string | null}): Promise<AuthUser>;
  findUserByEmail(email: string): Promise<(AuthUser & {passwordHash: string}) | null>;
  findUserById(userId: string): Promise<AuthUser | null>;
  createSession(input: {userId: string; tokenHash: string; expiresAt: string}): Promise<void>;
  findSessionByTokenHash(tokenHash: string): Promise<{user: AuthUser; expiresAt: string} | null>;
  revokeSession(tokenHash: string): Promise<void>;
  listProjectsForUser(userId: string): Promise<WorkspaceProject[]>;
  createProject(input: {
    ownerUserId: string;
    name: string;
    networkId: string;
    contractId?: string | null;
    retentionWindowDays?: number;
    rateLimitPerMin?: number;
  }): Promise<WorkspaceProject>;
  getProjectForUser(projectId: string, userId: string): Promise<WorkspaceProject | null>;
  updateProject(
    projectId: string,
    patch: Partial<Pick<WorkspaceProject, 'name' | 'networkId' | 'contractId' | 'retentionWindowDays' | 'rateLimitPerMin'>>
  ): Promise<WorkspaceProject | null>;
  deleteProject(projectId: string): Promise<boolean>;
  upsertMember(projectId: string, userId: string, role: WorkspaceRole): Promise<void>;
  listApiKeys(projectId: string): Promise<WorkspaceApiKeyMeta[]>;
  createApiKey(input: {
    projectId: string;
    createdByUserId: string;
    name: string;
    keyPrefix: string;
    keyHash: string;
    role: ApiKeyRole;
    rateLimitPerMin: number;
  }): Promise<WorkspaceApiKeyMeta>;
  revokeApiKey(projectId: string, keyId: string): Promise<WorkspaceApiKeyMeta | null>;
  authenticateApiKey(keyHash: string): Promise<WorkspaceApiKeyMeta | null>;
  recordApiKeyUsage(keyId: string): Promise<void>;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexDigest] = parts;
  const expected = Buffer.from(hexDigest, 'hex');
  const actual = scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

export function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export function generateSessionToken(): {rawToken: string; tokenHash: string} {
  const rawToken = `nps_${randomBytes(32).toString('hex')}`;
  return {rawToken, tokenHash: hashToken(rawToken)};
}

export function generateApiKeySecret(): {rawKey: string; keyPrefix: string; keyHash: string} {
  const prefix = randomBytes(4).toString('hex');
  const secret = randomBytes(24).toString('hex');
  const rawKey = `np_live_${prefix}_${secret}`;
  return {
    rawKey,
    keyPrefix: `np_live_${prefix}`,
    keyHash: hashToken(rawKey)
  };
}

export function hasRolePermission(role: WorkspaceRole | undefined, required: WorkspaceRole): boolean {
  const rank: Record<WorkspaceRole, number> = {
    viewer: 1,
    member: 2,
    admin: 3,
    owner: 4
  };
  if (!role) return false;
  return rank[role] >= rank[required];
}

export function createInMemoryAuthWorkspaceStore(): AuthWorkspaceStore {
  return createFileAuthWorkspaceStore(null);
}

export function createFileAuthWorkspaceStore(
  filePath: string | null = path.join(os.tmpdir(), 'nodepath-auth-store.json')
): AuthWorkspaceStore {
  const users = new Map<string, AuthUser & {passwordHash: string}>();
  const usersByEmail = new Map<string, string>();
  const sessions = new Map<string, {userId: string; expiresAt: string; revokedAt: string | null}>();
  const projects = new Map<string, WorkspaceProject>();
  const members = new Map<string, Map<string, WorkspaceRole>>();
  const apiKeys = new Map<string, WorkspaceApiKeyMeta & {keyHash: string}>();
  const apiKeyByHash = new Map<string, string>();

  function load() {
    if (!filePath) return;
    try {
      if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) return;
      const raw = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ filePath, 'utf8'));
      for (const u of raw.users || []) {
        users.set(u.id, u);
        usersByEmail.set(u.email, u.id);
      }
      for (const [k, s] of raw.sessions || []) sessions.set(k, s);
      for (const p of raw.projects || []) projects.set(p.id, p);
      for (const [pid, entries] of raw.members || []) members.set(pid, new Map(entries));
      for (const k of raw.apiKeys || []) {
        apiKeys.set(k.id, k);
        apiKeyByHash.set(k.keyHash, k.id);
      }
    } catch {
      // Ignore corrupt local auth cache
    }
  }

  function save() {
    if (!filePath) return;
    try {
      const snapshot = {
        users: [...users.values()],
        sessions: [...sessions.entries()],
        projects: [...projects.values()],
        members: [...members.entries()].map(([pid, m]) => [pid, [...m.entries()]]),
        apiKeys: [...apiKeys.values()]
      };
      fs.writeFileSync(filePath, JSON.stringify(snapshot), 'utf8');
    } catch {
      // Ignore read-only filesystem errors
    }
  }

  load();

  return {
    async createUser({email, passwordHash, displayName = null}) {
      load();
      const normalized = email.trim().toLowerCase();
      if (usersByEmail.has(normalized)) {
        throw new Error('EMAIL_EXISTS');
      }
      const user: AuthUser & {passwordHash: string} = {
        id: randomUUID(),
        email: normalized,
        displayName,
        passwordHash,
        createdAt: new Date().toISOString()
      };
      users.set(user.id, user);
      usersByEmail.set(normalized, user.id);
      save();
      return {id: user.id, email: user.email, displayName: user.displayName, createdAt: user.createdAt};
    },

    async findUserByEmail(email) {
      load();
      const id = usersByEmail.get(email.trim().toLowerCase());
      if (!id) return null;
      return users.get(id) ?? null;
    },

    async findUserById(userId) {
      load();
      const user = users.get(userId);
      if (!user) return null;
      return {id: user.id, email: user.email, displayName: user.displayName, createdAt: user.createdAt};
    },

    async createSession({userId, tokenHash, expiresAt}) {
      load();
      sessions.set(tokenHash, {userId, expiresAt, revokedAt: null});
      save();
    },

    async findSessionByTokenHash(tokenHash) {
      load();
      const session = sessions.get(tokenHash);
      if (!session || session.revokedAt) return null;
      if (Date.parse(session.expiresAt) <= Date.now()) return null;
      const user = users.get(session.userId);
      if (!user) return null;
      return {
        user: {id: user.id, email: user.email, displayName: user.displayName, createdAt: user.createdAt},
        expiresAt: session.expiresAt
      };
    },

    async revokeSession(tokenHash) {
      load();
      const session = sessions.get(tokenHash);
      if (session) {
        session.revokedAt = new Date().toISOString();
        save();
      }
    },

    async listProjectsForUser(userId) {
      load();
      const result: WorkspaceProject[] = [];
      for (const project of projects.values()) {
        const role = members.get(project.id)?.get(userId);
        if (role) {
          result.push({...project, role});
        }
      }
      return result;
    },

    async createProject({
      ownerUserId,
      name,
      networkId,
      contractId = null,
      retentionWindowDays = 30,
      rateLimitPerMin = 120
    }) {
      load();
      const now = new Date().toISOString();
      const project: WorkspaceProject = {
        id: randomUUID(),
        ownerUserId,
        name,
        networkId,
        contractId,
        retentionWindowDays,
        rateLimitPerMin,
        createdAt: now,
        updatedAt: now
      };
      projects.set(project.id, project);
      members.set(project.id, new Map([[ownerUserId, 'owner']]));
      save();
      return {...project, role: 'owner'};
    },

    async getProjectForUser(projectId, userId) {
      load();
      const project = projects.get(projectId);
      if (!project) return null;
      const role = members.get(projectId)?.get(userId);
      if (!role) return null;
      return {...project, role};
    },

    async updateProject(projectId, patch) {
      load();
      const existing = projects.get(projectId);
      if (!existing) return null;
      const updated: WorkspaceProject = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString()
      };
      projects.set(projectId, updated);
      save();
      return updated;
    },

    async deleteProject(projectId) {
      load();
      const existed = projects.delete(projectId);
      members.delete(projectId);
      for (const [keyId, key] of apiKeys.entries()) {
        if (key.projectId === projectId) {
          apiKeys.delete(keyId);
          apiKeyByHash.delete(key.keyHash);
        }
      }
      save();
      return existed;
    },

    async upsertMember(projectId, userId, role) {
      load();
      let map = members.get(projectId);
      if (!map) {
        map = new Map();
        members.set(projectId, map);
      }
      map.set(userId, role);
      save();
    },

    async listApiKeys(projectId) {
      load();
      const list: WorkspaceApiKeyMeta[] = [];
      for (const item of apiKeys.values()) {
        if (item.projectId === projectId) {
          const {keyHash: _hash, ...meta} = item;
          list.push(meta);
        }
      }
      return list;
    },

    async createApiKey({projectId, createdByUserId, name, keyPrefix, keyHash, role, rateLimitPerMin}) {
      load();
      const record: WorkspaceApiKeyMeta & {keyHash: string} = {
        id: randomUUID(),
        projectId,
        createdByUserId,
        name,
        keyPrefix,
        keyHash,
        role,
        rateLimitPerMin,
        usageCount: 0,
        lastUsedAt: null,
        revokedAt: null,
        createdAt: new Date().toISOString()
      };
      apiKeys.set(record.id, record);
      apiKeyByHash.set(keyHash, record.id);
      save();
      const {keyHash: _hash, ...meta} = record;
      return meta;
    },

    async revokeApiKey(projectId, keyId) {
      load();
      const record = apiKeys.get(keyId);
      if (!record || record.projectId !== projectId) return null;
      record.revokedAt = new Date().toISOString();
      save();
      const {keyHash: _hash, ...meta} = record;
      return meta;
    },

    async authenticateApiKey(keyHash) {
      load();
      const keyId = apiKeyByHash.get(keyHash);
      if (!keyId) return null;
      const record = apiKeys.get(keyId);
      if (!record || record.revokedAt) return null;
      const {keyHash: _hash, ...meta} = record;
      return meta;
    },

    async recordApiKeyUsage(keyId) {
      load();
      const record = apiKeys.get(keyId);
      if (record) {
        record.usageCount += 1;
        record.lastUsedAt = new Date().toISOString();
        save();
      }
    }
  };
}
