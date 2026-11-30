import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true, open: false } });
try {
  const { API_ENDPOINTS } = await server.ssrLoadModule('/src/config/apiConfig.js');
  const services = ['identity', 'profile', 'notification', 'post', 'file', 'chat', 'social', 'interaction', 'group'];
  const specs = new Map(await Promise.all(services.map(async (service, i) => {
    const response = await fetch(`http://localhost:${8081 + i}/${service}/v3/api-docs`);
    if (!response.ok) throw new Error(`${service} OpenAPI: HTTP ${response.status}`);
    return [service, await response.json()];
  })));
  let count = 0; const missing = [];
  for (const [section, endpoints] of Object.entries(API_ENDPOINTS)) {
    for (const [name, endpoint] of Object.entries(endpoints)) {
      const [, service, ...segments] = endpoint.split('/');
      const path = '/' + segments.join('/');
      const normalize = value => value.replace(/:[^/]+|\{[^}]+\}/g, '{}').replace(/\/$/, '') || '/';
      if (!specs.has(service) || !Object.keys(specs.get(service).paths).some(p => normalize(p) === normalize(path))) {
        missing.push(`${section}.${name}: ${endpoint}`);
      }
      count++;
    }
  }
  if (missing.length) throw new Error(`Endpoints absent from live backend:\n${missing.join('\n')}`);
  console.log(`PASS: ${count} frontend endpoint definitions match the 9 live OpenAPI documents.`);
} finally {
  await server.close();
}
