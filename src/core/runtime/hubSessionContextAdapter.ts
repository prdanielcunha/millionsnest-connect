import {
  CanonicalContextResolution,
  CanonicalCoreContext,
} from './connectCore';

export interface HubConnectSessionUser {
  uid: string;
  displayName?: string;
  systemRole: string | null;
  capabilities: string[];
}

export interface HubConnectSessionOrganization {
  id: string;
  organizationRole: string | null;
  permissions: string[];
  capabilities: string[];
}

export interface HubConnectSessionAppAccess {
  appId: 'musicscale' | 'nestlocal' | 'nestfinance' | 'nestjourney';
  organizationId: string;
  accessible: boolean;
  decisionState: 'granted' | 'denied';
}

export interface HubConnectSessionContextResponse {
  success: boolean;
  protocolVersion: string;
  user?: HubConnectSessionUser;
  globalAccess?: boolean;
  activeOrganizationId?: string | null;
  activeOrganization?: HubConnectSessionOrganization | null;
  appAccess?: {
    musicscale: HubConnectSessionAppAccess;
    nestlocal?: HubConnectSessionAppAccess;
    nestfinance?: HubConnectSessionAppAccess;
    nestjourney?: HubConnectSessionAppAccess;
  } | null;
}

function uniqueStrings(...groups: Array<string[] | undefined>): string[] {
  return Array.from(
    new Set(
      groups
        .flatMap((group) => group ?? [])
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  );
}

/**
 * Maps the verified Hub Connect Session Context protocol into the neutral
 * Connect Core context. It does not grant permissions and does not perform
 * network I/O; the real provider is responsible for calling the canonical Hub
 * server endpoint and the downstream Tool Gateway must revalidate authority.
 */
export function mapHubConnectSessionContext(
  payload: HubConnectSessionContextResponse,
): CanonicalContextResolution {
  if (!payload.success || !payload.user?.uid) {
    return {
      status: 'identity_required',
      reason: 'Antes de acessar informações da sua igreja, precisamos confirmar sua conta.',
    };
  }

  const activeOrganization = payload.activeOrganization;
  const activeOrganizationId = payload.activeOrganizationId;

  if (!activeOrganization || !activeOrganizationId) {
    return {
      status: 'organization_required',
      reason: 'De qual igreja/organização você está falando?',
    };
  }

  if (activeOrganization.id !== activeOrganizationId) {
    return {
      status: 'denied',
      reason: 'O contexto da organização retornado pelo Hub está inconsistente.',
    };
  }

  const musicScaleAccess = payload.appAccess?.musicscale;
  const nestLocalAccess = payload.appAccess?.nestlocal;
  if (
    musicScaleAccess &&
    musicScaleAccess.organizationId !== activeOrganizationId
  ) {
    return {
      status: 'denied',
      reason: 'O acesso do MusicScale não corresponde à organização ativa.',
    };
  }
  if (
    nestLocalAccess &&
    nestLocalAccess.organizationId !== activeOrganizationId
  ) {
    return {
      status: 'denied',
      reason: 'O acesso do NestLocal não corresponde à organização ativa.',
    };
  }

  for (const appId of ['nestfinance', 'nestjourney'] as const) {
    const access = payload.appAccess?.[appId];
    if (access && (access.organizationId !== activeOrganizationId || access.appId !== appId)) {
      return { status: 'denied', reason: 'O contexto do aplicativo não corresponde à organização ativa.' };
    }
  }
  const firstName = typeof payload.user.displayName === 'string'
    ? payload.user.displayName.trim().split(/\s+/, 1)[0] : '';
  const context: CanonicalCoreContext = {
    actorUid: payload.user.uid,
    ...(/^[\p{L}\p{M}’-]{1,32}$/u.test(firstName) ? { actorFirstName: firstName } : {}),
    systemRole: payload.user.systemRole ?? null,
    globalAccess: payload.globalAccess === true,
    organizationId: activeOrganizationId,
    organizationRole: activeOrganization.organizationRole ?? null,
    permissions: uniqueStrings(activeOrganization.permissions),
    capabilities: uniqueStrings(
      payload.user.capabilities,
      activeOrganization.capabilities,
    ),
    appAccess: {
      nestfinance: payload.appAccess?.nestfinance?.accessible === true && payload.appAccess.nestfinance.decisionState === 'granted',
      nestjourney: payload.appAccess?.nestjourney?.accessible === true && payload.appAccess.nestjourney.decisionState === 'granted',
      musicscale:
        musicScaleAccess?.accessible === true &&
        musicScaleAccess.decisionState === 'granted',
      nestlocal:
        nestLocalAccess?.accessible === true &&
        nestLocalAccess.decisionState === 'granted',
    },
  };

  return { status: 'resolved', context };
}
