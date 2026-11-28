import http from 'node:http';
import { Duplex } from 'node:stream';

/**
 * Ejecuta una petición HTTP directamente contra una instancia de Express `app`
 * usando streams en memoria (sin abrir sockets TCP), o contra `DEPLOY_API_URL` si se define.
 */
export const invokeApp = async (
  app,
  urlPath,
  { method = 'GET', headers = {}, body = null, baseUrl = process.env.DEPLOY_API_URL } = {},
) => {
  if (baseUrl) {
    const res = await fetch(`${baseUrl.replace(/\/+$/, '')}${urlPath}`, {
      method,
      headers,
      body,
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return {
      status: res.status,
      ok: res.ok,
      headers: {
        get: (k) => res.headers.get(k),
      },
      text,
      json,
    };
  }

  let bodyBuffer = Buffer.alloc(0);
  const normalizedHeaders = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)]),
  );

  if (body !== null && body !== undefined) {
    if (typeof FormData !== 'undefined' && body instanceof FormData) {
      const tempReq = new Response(body);
      const ct = tempReq.headers.get('content-type');
      if (ct) normalizedHeaders['content-type'] = ct;
      bodyBuffer = Buffer.from(await tempReq.arrayBuffer());
    } else if (Buffer.isBuffer(body)) {
      bodyBuffer = body;
    } else if (typeof body === 'string') {
      bodyBuffer = Buffer.from(body, 'utf8');
    } else {
      bodyBuffer = Buffer.from(JSON.stringify(body), 'utf8');
      if (!normalizedHeaders['content-type']) {
        normalizedHeaders['content-type'] = 'application/json';
      }
    }
    normalizedHeaders['content-length'] = String(bodyBuffer.length);
  }

  return new Promise((resolve, reject) => {
    const socket = new Duplex({
      read() {},
      write(_chunk, _enc, cb) {
        cb();
      },
    });
    socket.remoteAddress = '127.0.0.1';

    const req = new http.IncomingMessage(socket);
    req.method = method.toUpperCase();
    req.url = urlPath;
    req.headers = {
      host: 'localhost:3000',
      ...normalizedHeaders,
    };

    const res = new http.ServerResponse(req);
    res.assignSocket(socket);

    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = (chunk, encoding, cb) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof encoding === 'string' ? encoding : 'utf8'));
      }
      return origWrite(chunk, encoding, cb);
    };

    res.end = (chunk, encoding, cb) => {
      if (chunk && typeof chunk !== 'function') {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof encoding === 'string' ? encoding : 'utf8'));
      }
      origEnd(chunk, encoding, cb);

      const rawHeaders = res.getHeaders();
      const text = Buffer.concat(chunks).toString('utf8');
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }

      res.emit('finish');
      resolve({
        status: res.statusCode,
        ok: res.statusCode >= 200 && res.statusCode < 300,
        headers: {
          get(name) {
            const val = rawHeaders[String(name).toLowerCase()];
            return val === undefined ? null : String(val);
          },
        },
        text,
        json,
      });
    };

    try {
      app(req, res);
      if (bodyBuffer.length > 0) {
        req.push(bodyBuffer);
      }
      req.push(null);
    } catch (err) {
      reject(err);
    }
  });
};
