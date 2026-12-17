// Ticket 0254: a response that is not JSON (a static server's HTML fallback, a misroute) or a fetch that never
// arrives is "no data", read without throwing or a console warning; and the dev/preview servers answer the edge
// Worker's two routes with its empty case, so a local boot has a clean console. The stub never reaches the build.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { jsonBody, fetchJson } from '../../src/jsonBody.js';
import config, { apiStub } from '../../vite.config.js';

const html = () => new Response('<!DOCTYPE html><html></html>', { status: 200, headers: { 'content-type': 'text/html' } });
const json = (o, ct = 'application/json') => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': ct } });

describe('jsonBody / fetchJson (0254)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reads a JSON body', async () => {
    expect(await jsonBody(json({ metars: [{ icaoId: 'KDFW' }] }))).toEqual({ metars: [{ icaoId: 'KDFW' }] });
    expect(await jsonBody(json({ a: 1 }, 'application/json; charset=utf-8'))).toEqual({ a: 1 });
  });

  it('an HTML page with status 200, a non-JSON type, a bad JSON body or a non-2xx status is null, with no warning', async () => {
    const warn = vi.spyOn(console, 'warn');
    const error = vi.spyOn(console, 'error');
    expect(await jsonBody(html())).toBeNull();
    expect(await jsonBody(new Response('{"a":1}', { status: 200 }))).toBeNull(); // text/plain by default
    expect(await jsonBody(new Response('{not json', { status: 200, headers: { 'content-type': 'application/json' } }))).toBeNull();
    expect(await jsonBody(new Response('{"error":"x"}', { status: 503, headers: { 'content-type': 'application/json' } }))).toBeNull();
    expect(await jsonBody(null)).toBeNull();
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it('fetchJson: a network error is null, not a throw; the request is passed through', async () => {
    const warn = vi.spyOn(console, 'warn');
    const offline = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
    expect(await fetchJson('/openaero/api/metar', { cache: 'no-store' }, offline)).toBeNull();
    expect(offline).toHaveBeenCalledWith('/openaero/api/metar', { cache: 'no-store' });
    expect(await fetchJson('/x', {}, () => Promise.resolve(html()))).toBeNull();
    expect(await fetchJson('/x', {}, () => Promise.resolve(json({ metars: [] })))).toEqual({ metars: [] });
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('the dev/preview /api stub (0254)', () => {
  // Drive the plugin's middleware the way Connect does.
  function serve(url) {
    let mw = null;
    const server = { middlewares: { use: (fn) => { mw = fn; } } };
    apiStub.configurePreviewServer(server);
    const res = { statusCode: 200, headers: {}, body: null, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = b; } };
    const next = vi.fn();
    mw({ url }, res, next);
    return { res, next };
  }

  it('answers api/config with no key and api/metar with no reports, as JSON, uncached', () => {
    const c = serve('/openaero/api/config');
    expect(JSON.parse(c.res.body)).toEqual({});
    expect(c.res.headers['content-type']).toMatch(/^application\/json/);
    expect(c.res.headers['cache-control']).toBe('no-store');
    const m = serve('/openaero/api/metar?ids=KDFW,KDAL&t=29716523');
    expect(JSON.parse(m.res.body)).toEqual({ metars: [] });
    expect(m.res.headers['content-type']).toMatch(/^application\/json/);
    expect(c.next).not.toHaveBeenCalled();
    expect(m.next).not.toHaveBeenCalled();
  });

  it('leaves every other path to the server', () => {
    for (const url of ['/openaero/', '/openaero/index.html', '/openaero/api/other', '/api/metar', '/openaero/apix/metar']) {
      const { res, next } = serve(url);
      expect(next, url).toHaveBeenCalledOnce();
      expect(res.body, url).toBeNull();
    }
  });

  it('runs on the dev and preview servers only: it is in the config but has no build hooks', () => {
    expect(config.plugins).toContain(apiStub);
    expect(apiStub.apply).toBe('serve');
    // Returning a function from configureServer makes Vite call it later as a post hook (with no request).
    expect(apiStub.configureServer({ middlewares: { use: () => () => {} } })).toBeUndefined();
    expect(apiStub.configurePreviewServer({ middlewares: { use: () => () => {} } })).toBeUndefined();
    for (const hook of ['transform', 'generateBundle', 'writeBundle', 'closeBundle', 'renderChunk', 'load', 'resolveId']) {
      expect(apiStub[hook], hook).toBeUndefined();
    }
  });
});
