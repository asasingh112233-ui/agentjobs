(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.AgentJobsShortlistShare = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var MAX_ROLES = 20;
  var WARN_URL_LENGTH = 2000;
  var MAX_PAYLOAD_CHARS = 32000;
  var MAX_DECOMPRESSED_BYTES = 131072;
  var PREFIX_COMPRESSED = 'z1.';
  var PREFIX_JSON = 'j1.';
  var SLUG_RE = /^[a-z0-9-]+$/;

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function sanitizeUrl(v) {
    try {
      var raw = String(v == null ? '' : v).trim();
      if (!raw) return '#';
      var u = new URL(raw);
      return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '#';
    } catch (e) {
      return '#';
    }
  }

  function isValidSlug(v) {
    return typeof v === 'string' && SLUG_RE.test(v);
  }

  function clip(v, max) {
    var s = String(v == null ? '' : v).trim();
    return s.length > max ? s.slice(0, max) : s;
  }

  function toTuple(job) {
    var rawUrl = job.applyUrl || job.sourceUrl || '';
    var safe = rawUrl ? sanitizeUrl(rawUrl) : '#';
    return [
      clip(job.id, 160),
      clip(job.title, 300),
      clip(job.company, 160),
      clip(job.location, 200),
      safe === '#' ? '' : clip(safe, 2000),
      clip(job.verifiedAt, 10),
    ];
  }

  function fromTuple(tuple) {
    if (!Array.isArray(tuple) || tuple.length < 2) return null;
    var id = clip(tuple[0], 160);
    var title = clip(tuple[1], 300);
    if (!id && !title) return null;
    return {
      id: id,
      title: title,
      company: clip(tuple[2], 160),
      location: clip(tuple[3], 200),
      applyUrl: sanitizeUrl(tuple[4]),
      verifiedAt: clip(tuple[5], 10),
    };
  }

  function bytesToBase64Url(bytes) {
    var b64;
    if (typeof btoa === 'function') {
      var binary = '';
      var chunk = 8192;
      for (var i = 0; i < bytes.length; i += chunk) {
        var slice = bytes.subarray(i, Math.min(i + chunk, bytes.length));
        binary += String.fromCharCode.apply(null, slice);
      }
      b64 = btoa(binary);
    } else if (typeof Buffer !== 'undefined') {
      b64 = Buffer.from(bytes).toString('base64');
    } else {
      throw new Error('Base64 encoder unavailable');
    }
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function base64UrlToBytes(str) {
    if (typeof str !== 'string' || !str || !/^[A-Za-z0-9_-]+$/.test(str)) {
      throw new Error('Invalid base64url payload');
    }
    var padded = str.replace(/-/g, '+').replace(/_/g, '/');
    var padLen = (4 - (padded.length % 4)) % 4;
    if (padLen === 3) throw new Error('Invalid base64url length');
    padded += '==='.slice(0, padLen);
    if (typeof atob === 'function') {
      var binary = atob(padded);
      var out = new Uint8Array(binary.length);
      for (var i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
      return out;
    }
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(padded, 'base64'));
    }
    throw new Error('Base64 decoder unavailable');
  }

  function readStreamBytes(readable, maxBytes) {
    var reader = readable.getReader();
    var chunks = [];
    var total = 0;
    function pump() {
      return reader.read().then(function (res) {
        if (res.done) {
          var merged = new Uint8Array(total);
          var offset = 0;
          for (var i = 0; i < chunks.length; i++) {
            merged.set(chunks[i], offset);
            offset += chunks[i].length;
          }
          return merged;
        }
        var value = res.value;
        total += value.byteLength;
        if (maxBytes && total > maxBytes) {
          return reader.cancel().then(function () {
            throw new Error('Payload exceeds size limit');
          });
        }
        chunks.push(value);
        return pump();
      });
    }
    return pump();
  }

  function runStream(stream, bytes, maxBytes) {
    var readPromise = readStreamBytes(stream.readable, maxBytes);
    var writer = stream.writable.getWriter();
    return writer.write(bytes)
      .then(function () { return writer.close(); })
      .then(function () { return readPromise; }, function (err) {
        readPromise.catch(function () {});
        throw err;
      });
  }

  function utf8Encode(str) {
    if (typeof TextEncoder === 'function') return new TextEncoder().encode(str);
    return new Uint8Array(Buffer.from(str, 'utf8'));
  }

  function utf8Decode(bytes) {
    if (typeof TextDecoder === 'function') return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return Buffer.from(bytes).toString('utf8');
  }

  function hasCompressionStream() {
    return typeof CompressionStream === 'function';
  }

  function hasDecompressionStream() {
    return typeof DecompressionStream === 'function';
  }

  function resolveBaseUrl(options) {
    if (options && options.baseUrl) return String(options.baseUrl).replace(/#.*$/, '');
    if (options && options.origin) return String(options.origin).replace(/\/+$/, '') + '/s';
    if (typeof location !== 'undefined' && location.origin && location.origin !== 'null') {
      return location.origin + '/s';
    }
    return 'https://agent-jobs.pages.dev/s';
  }

  async function encodeShortlist(jobs, options) {
    var opts = options || {};
    var valid = Array.isArray(jobs)
      ? jobs.filter(function (j) { return j && typeof j === 'object' && (j.id || j.title); })
      : [];
    var totalCount = valid.length;
    var truncated = totalCount > MAX_ROLES;
    var kept = valid.slice(0, MAX_ROLES);
    var tuples = kept.map(toTuple);
    var rawBytes = utf8Encode(JSON.stringify(tuples));

    var payload = '';
    var format = 'j1';
    if (!opts.forceUncompressed && hasCompressionStream()) {
      try {
        var cs = new CompressionStream('deflate-raw');
        var compressed = await runStream(cs, rawBytes, MAX_DECOMPRESSED_BYTES);
        payload = PREFIX_COMPRESSED + bytesToBase64Url(compressed);
        format = 'z1';
      } catch (e) {
        payload = PREFIX_JSON + bytesToBase64Url(rawBytes);
        format = 'j1';
      }
    } else {
      payload = PREFIX_JSON + bytesToBase64Url(rawBytes);
      format = 'j1';
    }

    var baseUrl = resolveBaseUrl(opts);
    var url = baseUrl + '#' + payload;
    var isLong = url.length > WARN_URL_LENGTH;
    var warnings = [];
    if (truncated) {
      warnings.push('Only the first ' + MAX_ROLES + ' of ' + totalCount + ' saved roles were included in this share link.');
    }
    if (isLong) {
      warnings.push('This share link is ' + url.length + ' characters long (over ' + WARN_URL_LENGTH + '). Some apps or messengers may shorten long links.');
    }

    return {
      payload: payload,
      url: url,
      format: format,
      roleCount: tuples.length,
      totalCount: totalCount,
      truncated: truncated,
      isLong: isLong,
      urlLength: url.length,
      warnings: warnings,
    };
  }

  async function decodeShortlist(hashOrPayload) {
    var raw = String(hashOrPayload == null ? '' : hashOrPayload).trim();
    if (raw.charAt(0) === '#') raw = raw.slice(1);
    if (!raw) return { ok: false, reason: 'empty', roles: [], truncated: false };
    if (raw.length > MAX_PAYLOAD_CHARS) return { ok: false, reason: 'too_large', roles: [], truncated: false };

    var format;
    var jsonText;
    if (raw.indexOf(PREFIX_COMPRESSED) === 0) {
      format = 'z1';
      var zBody = raw.slice(PREFIX_COMPRESSED.length);
      if (!zBody) return { ok: false, reason: 'invalid', roles: [], truncated: false };
      if (!hasDecompressionStream()) return { ok: false, reason: 'unsupported', roles: [], truncated: false };
      try {
        var zBytes = base64UrlToBytes(zBody);
        var ds = new DecompressionStream('deflate-raw');
        var inflated = await runStream(ds, zBytes, MAX_DECOMPRESSED_BYTES);
        jsonText = utf8Decode(inflated);
      } catch (e) {
        return { ok: false, reason: 'invalid', roles: [], truncated: false };
      }
    } else if (raw.indexOf(PREFIX_JSON) === 0) {
      format = 'j1';
      var jBody = raw.slice(PREFIX_JSON.length);
      if (!jBody) return { ok: false, reason: 'invalid', roles: [], truncated: false };
      try {
        var jBytes = base64UrlToBytes(jBody);
        jsonText = utf8Decode(jBytes);
      } catch (e) {
        return { ok: false, reason: 'invalid', roles: [], truncated: false };
      }
    } else {
      return { ok: false, reason: 'invalid', roles: [], truncated: false };
    }

    var parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (e) {
      return { ok: false, reason: 'invalid', roles: [], truncated: false };
    }
    if (!Array.isArray(parsed)) return { ok: false, reason: 'invalid', roles: [], truncated: false };
    if (parsed.length === 0) return { ok: false, reason: 'empty', roles: [], truncated: false };

    var roles = [];
    for (var i = 0; i < parsed.length && roles.length < MAX_ROLES; i++) {
      var item = fromTuple(parsed[i]);
      if (item) roles.push(item);
    }
    if (roles.length === 0) return { ok: false, reason: 'invalid', roles: [], truncated: false };

    return {
      ok: true,
      format: format,
      roles: roles,
      truncated: parsed.length > MAX_ROLES,
    };
  }

  return {
    MAX_ROLES: MAX_ROLES,
    WARN_URL_LENGTH: WARN_URL_LENGTH,
    PREFIX_COMPRESSED: PREFIX_COMPRESSED,
    PREFIX_JSON: PREFIX_JSON,
    esc: esc,
    sanitizeUrl: sanitizeUrl,
    isValidSlug: isValidSlug,
    toTuple: toTuple,
    fromTuple: fromTuple,
    encodeShortlist: encodeShortlist,
    decodeShortlist: decodeShortlist,
  };
});
