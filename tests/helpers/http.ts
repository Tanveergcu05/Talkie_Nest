import http from 'http';
import type { Express } from 'express';

export interface HttpResponse<T = unknown> {
  status: number;
  body: T;
  headers: Headers;
}

/**
 * Run a single HTTP request against an Express app without starting a persistent server.
 */
export async function requestApp<T = unknown>(
  app: Express,
  method: string,
  path: string,
  options?: {
    headers?: Record<string, string>;
    body?: unknown;
    rawBody?: string;
    signal?: AbortSignal;
  },
): Promise<HttpResponse<T>> {
  const server = http.createServer(app);

  return new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;

      const headers: Record<string, string> = { ...(options?.headers ?? {}) };
      let bodyStr: string | undefined;
      if (options?.rawBody !== undefined) {
        bodyStr = options.rawBody;
        if (!headers['Content-Type']) headers['Content-Type'] = 'application/json';
      } else if (options?.body !== undefined) {
        bodyStr = JSON.stringify(options.body);
        headers['Content-Type'] = 'application/json';
      }

      fetch(`http://127.0.0.1:${port}${path}`, {
        method,
        headers,
        body: bodyStr,
        signal: options?.signal,
      })
        .then(async (res) => {
          const text = await res.text();
          let body: T;
          try {
            body = JSON.parse(text) as T;
          } catch {
            body = text as T;
          }
          server.close();
          resolve({ status: res.status, body, headers: res.headers });
        })
        .catch((err) => {
          server.close();
          reject(err);
        });
    });
  });
}
