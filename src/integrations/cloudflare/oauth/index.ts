import {
  CLOUDFLARE_OAUTH_AUTH_URL,
  CLOUDFLARE_OAUTH_REVOKE_URL,
  CLOUDFLARE_OAUTH_TOKEN_URL,
  CLOUDFLARE_OAUTH_USERINFO_URL,
} from '../../../worker/cloudflare-api';
import { createLegacyCloudflareClient } from '../client';
import type { WorkerEnv } from '../../../worker/types';

export {
  CLOUDFLARE_OAUTH_AUTH_URL,
  CLOUDFLARE_OAUTH_REVOKE_URL,
  CLOUDFLARE_OAUTH_TOKEN_URL,
  CLOUDFLARE_OAUTH_USERINFO_URL,
};

export interface CloudflareOAuthFlowConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scopes: string;
}

export function buildCloudflareAuthorizeUrl(params: {
  clientId: string;
  redirectUri: string;
  scopes: string;
  state: string;
  codeChallenge: string;
}): string {
  const url = new URL(CLOUDFLARE_OAUTH_AUTH_URL);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('scope', params.scopes);
  url.searchParams.set('state', params.state);
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}

export async function exchangeCloudflareOAuthCode(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  params: {
    clientId: string;
    clientSecret: string;
    code: string;
    redirectUri: string;
    codeVerifier: string;
  }
) {
  const client = createLegacyCloudflareClient(env);
  return client.exchangeOAuthCode(params);
}

export async function refreshCloudflareOAuthToken(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  params: {
    clientId: string;
    clientSecret: string;
    refreshToken: string;
  }
) {
  const client = createLegacyCloudflareClient(env);
  return client.refreshOAuthToken(params);
}

export async function fetchCloudflareOAuthUserInfo(env: Pick<WorkerEnv, 'fetchImpl'>, accessToken: string) {
  const client = createLegacyCloudflareClient(env);
  return client.getOAuthUserInfo(accessToken);
}

export async function revokeCloudflareOAuthToken(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  params: {
    clientId: string;
    clientSecret: string;
    token: string;
  }
) {
  const client = createLegacyCloudflareClient(env);
  return client.revokeOAuthToken(params);
}
