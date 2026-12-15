/**
 * Export and Unicode-safe share link utilities for CodeNest.
 */

import { buildStandaloneDocument } from './preview.js';
import { createProject, MAX_TOTAL_CHARS } from './state.js';

const HASH_PREFIX = '#code=';
const MAX_SHARE_HASH_CHARS = 65536;

function bytesToBase64Url(bytes) {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(base64Url) {
  const normalized = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padding = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + padding);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeShareUrl(project) {
  const payload = {
    v: 1,
    name: String(project.name || 'Shared sketch').slice(0, 60),
    html: String(project.html || ''),
    css: String(project.css || ''),
    js: String(project.js || ''),
  };

  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  const encoded = bytesToBase64Url(bytes);

  if (encoded.length > MAX_SHARE_HASH_CHARS) {
    return {
      ok: false,
      url: '',
      error: 'This project is too large for a share link. Try downloading the HTML file instead.',
    };
  }

  const baseUrl = window.location.href.split('#')[0];
  return {
    ok: true,
    url: `${baseUrl}${HASH_PREFIX}${encoded}`,
    error: null,
  };
}

export function decodeShareHash(hash = window.location.hash) {
  if (!hash || !hash.startsWith(HASH_PREFIX)) {
    return { found: false, project: null, error: null };
  }

  const encoded = hash.slice(HASH_PREFIX.length).trim();
  if (!encoded || encoded.length > MAX_SHARE_HASH_CHARS) {
    return {
      found: true,
      project: null,
      error: 'This share link is empty or exceeds the safe size limit.',
    };
  }

  try {
    const bytes = base64UrlToBytes(encoded);
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const parsed = JSON.parse(json);

    if (!parsed || typeof parsed !== 'object') {
      return { found: true, project: null, error: 'The share link data was not valid.' };
    }

    const html = typeof parsed.html === 'string' ? parsed.html : '';
    const css = typeof parsed.css === 'string' ? parsed.css : '';
    const js = typeof parsed.js === 'string' ? parsed.js : '';

    if (html.length + css.length + js.length > MAX_TOTAL_CHARS) {
      return {
        found: true,
        project: null,
        error: 'The shared project is larger than the editor allows.',
      };
    }

    const name = typeof parsed.name === 'string' && parsed.name.trim()
      ? parsed.name.trim().slice(0, 60)
      : 'Shared sketch';

    return {
      found: true,
      project: createProject({ name, html, css, js }),
      error: null,
    };
  } catch {
    return {
      found: true,
      project: null,
      error: 'Could not read this share link — it may be incomplete or damaged.',
    };
  }
}

export function sanitizeFilename(name) {
  const cleaned = String(name || 'codenest-sketch')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${cleaned || 'codenest-sketch'}.html`;
}

export function downloadProjectAsHtml(project) {
  const htmlDoc = buildStandaloneDocument({
    title: project.name || 'CodeNest Sketch',
    html: project.html,
    css: project.css,
    js: project.js,
  });

  const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = sanitizeFilename(project.name);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
