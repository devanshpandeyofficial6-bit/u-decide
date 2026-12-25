const zlib = require('zlib');

const COMPRESSIBLE_RE = /json|text|javascript|xml|svg/i;
const MIN_BYTES = 1024;

function brotliCompression(req, res, next) {
  if (req.method === 'HEAD' || req.headers['x-no-compression']) return next();

  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  const useBr = acceptEncoding.includes('br');
  const useGzip = !useBr && acceptEncoding.includes('gzip');
  if (!useBr && !useGzip) return next();

  const origJson = res.json.bind(res);
  const origSend = res.send.bind(res);

  function compressAndSend(buffer, contentType) {
    if (res.headersSent || !buffer || buffer.length < MIN_BYTES) {
      if (contentType && !res.getHeader('Content-Type')) res.setHeader('Content-Type', contentType);
      return origSend(buffer);
    }

    const type = String(res.getHeader('Content-Type') || contentType || '');
    if (!COMPRESSIBLE_RE.test(type) || res.getHeader('Content-Encoding')) {
      if (contentType && !res.getHeader('Content-Type')) res.setHeader('Content-Type', contentType);
      return origSend(buffer);
    }

    res.setHeader('Vary', 'Accept-Encoding');
    if (contentType && !res.getHeader('Content-Type')) res.setHeader('Content-Type', contentType);

    if (useBr) {
      zlib.brotliCompress(
        buffer,
        {
          params: {
            [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
            [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buffer.length,
          },
        },
        (err, compressed) => {
          if (err || compressed.length >= buffer.length) return origSend(buffer);
          res.setHeader('Content-Encoding', 'br');
          res.setHeader('Content-Length', compressed.length);
          return origSend(compressed);
        }
      );
      return res;
    }

    zlib.gzip(buffer, { level: 5 }, (err, compressed) => {
      if (err || compressed.length >= buffer.length) return origSend(buffer);
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Length', compressed.length);
      return origSend(compressed);
    });
    return res;
  }

  res.json = (body) => {
    const jsonBuf = Buffer.from(JSON.stringify(body), 'utf8');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return compressAndSend(jsonBuf, 'application/json; charset=utf-8');
  };

  res.send = (body) => {
    if (res.getHeader('Content-Encoding')) return origSend(body);
    if (Buffer.isBuffer(body)) return compressAndSend(body);
    if (typeof body === 'string') return compressAndSend(Buffer.from(body, 'utf8'));
    if (body && typeof body === 'object') return res.json(body);
    return origSend(body);
  };

  next();
}

module.exports = { brotliCompression };
