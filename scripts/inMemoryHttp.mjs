import http from 'node:http';

const servidores = new WeakMap();

const obtenerServidorLocal = (app) => {
  if (!servidores.has(app)) {
    servidores.set(
      app,
      new Promise((resolve, reject) => {
        const servidor = http.createServer(app);
        servidor.on('error', reject);
        servidor.listen(0, '127.0.0.1', () => {
          servidor.unref(); // no impide que el proceso termine
          resolve(`http://127.0.0.1:${servidor.address().port}`);
        });
      }),
    );
  }
  return servidores.get(app);
};

/**
 * Ejecuta una petición HTTP directamente contra una instancia de Express `app`
 * usando un servidor HTTP local efímero en 127.0.0.1, o contra `DEPLOY_API_URL` si se define.
 */
export const invokeApp = async (
  app,
  urlPath,
  { method = 'GET', headers = {}, body = null, baseUrl = process.env.DEPLOY_API_URL } = {},
) => {
  if (baseUrl) {
    const esCrudo =
      body === null ||
      body === undefined ||
      typeof body === 'string' ||
      Buffer.isBuffer(body) ||
      (typeof FormData !== 'undefined' && body instanceof FormData);
    const tieneContentType = Object.keys(headers).some((k) => k.toLowerCase() === 'content-type');
    const res = await fetch(`${baseUrl.replace(/\/+$/, '')}${urlPath}`, {
      method,
      headers: esCrudo || tieneContentType ? headers : { ...headers, 'Content-Type': 'application/json' },
      body: esCrudo ? body : JSON.stringify(body),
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

  // Servidor real efímero en loopback (uno por app, reutilizado). Simular el
  // socket a mano no es fiable con multer 2 / busboy (las subidas quedaban colgadas).
  // Se usa node:http (no fetch) porque en Vitest/happy-dom fetch reescribe la
  // cabecera Origin, y las pruebas de CORS necesitan enviarla tal cual.
  const localBase = await obtenerServidorLocal(app);

  let bodyBuffer = null;
  const normalizedHeaders = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)]),
  );
  if (body !== null && body !== undefined) {
    if (typeof FormData !== 'undefined' && body instanceof FormData) {
      const tempRes = new Response(body);
      const ct = tempRes.headers.get('content-type');
      if (ct) normalizedHeaders['content-type'] = ct;
      bodyBuffer = Buffer.from(await tempRes.arrayBuffer());
    } else if (Buffer.isBuffer(body)) {
      bodyBuffer = body;
    } else if (typeof body === 'string') {
      bodyBuffer = Buffer.from(body, 'utf8');
    } else {
      bodyBuffer = Buffer.from(JSON.stringify(body), 'utf8');
      normalizedHeaders['content-type'] ??= 'application/json';
    }
    normalizedHeaders['content-length'] = String(bodyBuffer.length);
  }

  return new Promise((resolve, reject) => {
    const req = http.request(
      `${localBase}${urlPath}`,
      { method: method.toUpperCase(), headers: normalizedHeaders },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('error', reject);
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = text ? JSON.parse(text) : null;
          } catch {
            json = null;
          }
          resolve({
            status: res.statusCode,
            ok: res.statusCode >= 200 && res.statusCode < 300,
            headers: {
              get(name) {
                const val = res.headers[String(name).toLowerCase()];
                return val === undefined ? null : String(val);
              },
            },
            text,
            json,
          });
        });
      },
    );
    req.on('error', reject);
    req.end(bodyBuffer ?? undefined);
  });
};
