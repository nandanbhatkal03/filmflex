import { AxiosError, AxiosHeaders, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';

/** A request the code under test sent, as the server would see it. */
export interface SentRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  data: unknown;
  params: unknown;
}

export interface FakeReply {
  status?: number;
  data?: unknown;
  headers?: Record<string, string>;
}

type Route = (req: SentRequest) => FakeReply | undefined;

/**
 * An axios adapter that answers from a function instead of the network, and records
 * every request. Statuses of 400 and above reject like a real failed response.
 */
export function createFakeServer(route: Route) {
  const sent: SentRequest[] = [];
  const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    const headers = AxiosHeaders.from(config.headers).toJSON() as Record<string, string>;
    const url = (config.url || '').replace(/^https?:\/\/[^/]+\/api/, '');
    const req: SentRequest = {
      method: (config.method || 'get').toUpperCase(),
      url,
      headers,
      data: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
      params: config.params,
    };
    sent.push(req);
    const reply = route(req) ?? { status: 404, data: { message: `no fake route for ${req.method} ${url}` } };
    const response = {
      data: reply.data ?? {},
      status: reply.status ?? 200,
      statusText: String(reply.status ?? 200),
      headers: reply.headers ?? {},
      config,
      request: {},
    };
    if (response.status >= 400) {
      throw new AxiosError(`Request failed with status code ${response.status}`, 'ERR_BAD_RESPONSE', config, {}, response);
    }
    return response;
  };
  return { adapter, sent };
}
