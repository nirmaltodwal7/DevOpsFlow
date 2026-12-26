const request = require('supertest');
const { createApp } = require('../src/app');

describe('DevOpsFlow Backend API', () => {
  let app;

  beforeAll(() => {
    process.env.DEMO_MODE = 'true';
    app = createApp();
  });

  test('GET /api/health returns live healthy status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('healthy');
    expect(res.body.live).toBe(true);
    expect(res.body.service).toBe('devopsflow-backend');
    expect(res.body.database).toHaveProperty('connected');
  });

  test('GET /api/metrics distinguishes liveRuntime from simulatedCluster', async () => {
    const res = await request(app).get('/api/metrics');
    expect(res.statusCode).toBe(200);
    expect(res.body.liveRuntime.isSimulated).toBe(false);
    expect(res.body.simulatedCluster.isSimulated).toBe(true);
    expect(res.body.simulatedCluster.notice).toMatch(/Simulated/i);
  });

  test('GET /metrics exposes Prometheus text format', async () => {
    const res = await request(app).get('/metrics');
    expect(res.statusCode).toBe(200);
    expect(res.text).toContain('devopsflow_http_requests_total');
  });

  test('GET /api/deployments and POST /api/deployments work with validation', async () => {
    const badRes = await request(app).post('/api/deployments').send({ service_name: 'x' });
    expect(badRes.statusCode).toBe(400);

    const createRes = await request(app).post('/api/deployments').send({
      service_name: 'devopsflow-backend',
      environment: 'staging',
      image_tag: 'sha-test123',
      commit_sha: 'test1234567890',
      status: 'succeeded',
    });
    expect(createRes.statusCode).toBe(201);
    expect(createRes.body.item.image_tag).toBe('sha-test123');

    const listRes = await request(app).get('/api/deployments');
    expect(listRes.statusCode).toBe(200);
    expect(Array.isArray(listRes.body.items)).toBe(true);
    expect(listRes.body.items.some((d) => d.image_tag === 'sha-test123')).toBe(true);
  });

  test('GET /api/pipelines, /api/infrastructure, /api/costs, /api/logs, /api/docs', async () => {
    const endpoints = ['/api/pipelines', '/api/infrastructure', '/api/costs', '/api/logs', '/api/docs'];
    for (const ep of endpoints) {
      const res = await request(app).get(ep);
      expect(res.statusCode).toBe(200);
    }
  });

  test('POST /api/demo/simulate-failure creates failed deployment, incident, and rollback', async () => {
    const res = await request(app).post('/api/demo/simulate-failure');
    expect(res.statusCode).toBe(201);
    expect(res.body.simulated).toBe(true);
    expect(res.body.failedDeployment.status).toBe('failed');
    expect(res.body.rollback.trigger_type).toBe('automated');
    expect(res.body.incident.status).toBe('resolved');
  });

  test('POST /api/incidents and PATCH /api/incidents/:id/resolve', async () => {
    const createRes = await request(app).post('/api/incidents').send({
      title: 'Test high memory alert on staging',
      severity: 'medium',
      environment: 'staging',
      service_name: 'devopsflow-backend',
    });
    expect(createRes.statusCode).toBe(201);
    const id = createRes.body.item.id;

    const resolveRes = await request(app).patch(`/api/incidents/${id}/resolve`);
    expect(resolveRes.statusCode).toBe(200);
    expect(resolveRes.body.item.status).toBe('resolved');
  });

  test('POST /api/rollbacks records manual rollback', async () => {
    const res = await request(app).post('/api/rollbacks').send({
      environment: 'staging',
      service_name: 'devopsflow-backend',
      from_version: 'sha-new999',
      to_version: 'sha-9a4f2c1',
      from_revision: 22,
      to_revision: 21,
      trigger_type: 'manual',
      reason: 'Manual rollback test during verification',
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.item.trigger_type).toBe('manual');
  });

  test('Unknown route returns 404 JSON', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.statusCode).toBe(404);
    expect(res.body.error).toBe('NotFound');
  });
});
