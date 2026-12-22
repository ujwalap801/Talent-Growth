import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

if (existsSync('.env')) process.loadEnvFile('.env');
const db = new PrismaClient();
let smokeAdminId;
const origin = 'http://localhost:5173';
const api = 'http://127.0.0.1:3051';
const server = spawn(process.execPath, ['apps/api/dist/main.js'], {
  env: { ...process.env, NODE_ENV: 'test', AUTH_DEV_EMAIL: 'true', EVIDENCE_DEV_STORAGE: 'true', AI_DEV_MOCK: 'true', APP_ORIGIN: origin, API_ORIGIN: api },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const stopped = once(server, 'exit');
const cookies = new Map();
let output = '';
server.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });

async function send(path, expected, body, method = 'POST', validOrigin = true) {
  const response = await fetch(api + '/api/v1' + path, {
    method,
    headers: {
      origin: validOrigin ? origin : 'http://invalid.example',
      'x-talentgrowth-csrf': '1',
      ...(body instanceof FormData ? {} : { 'content-type': 'application/json' }),
      cookie: [...cookies].map(([name, value]) => name + '=' + value).join('; '),
    },
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  assert.equal(response.status, expected, path);
  for (const cookie of response.headers.getSetCookie()) {
    const [pair] = cookie.split(';');
    const [name, value] = pair.split('=');
    if (value) cookies.set(name, value);
    else cookies.delete(name);
  }
  return response.status === 204 ? undefined : response.json();
}

async function localToken(page) {
  for (let attempt = 0; attempt < 25; attempt++) {
    const match = output.match(new RegExp('/' + page + '#token=([A-Za-z0-9_-]{43})'));
    if (match) return match[1];
    await delay(40);
  }
  throw new Error('Expected local email link was not emitted');
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    ready = await fetch(api + '/health/ready').then(response => response.ok).catch(() => false);
    if (ready) break;
    await delay(500);
  }
  assert.ok(ready, 'API and infrastructure must be ready');

  const id = Date.now().toString(36);
  const email = 'teacher-' + id + '@example.test';
  const password = 'teacher-example-password';
  const credentials = { email, password };

  await send('/auth/register', 403, { ...credentials, name: 'Maya Rao' }, 'POST', false);
  await send('/auth/register', 201, { ...credentials, name: 'Maya Rao' });
  await send('/auth/login', 401, credentials);
  const verification = await localToken('verify-email');
  await send('/auth/verify-email', 200, { token: verification });
  await send('/auth/verify-email', 400, { token: verification });
  assert.equal((await send('/auth/login', 200, credentials)).onboardingComplete, false);
  await send('/me/profile', 200, { profession: 'Teacher', specialization: 'Science', yearsExperience: 7, goal: '', slug: 'maya-' + id }, 'PATCH');
  assert.equal((await send('/auth/me', 200, undefined, 'GET')).onboardingComplete, true);

  const originalRefresh = cookies.get('tg_refresh');
  assert.ok(originalRefresh);
  await send('/auth/refresh', 200);
  const rotatedRefresh = cookies.get('tg_refresh');
  assert.ok(rotatedRefresh);
  assert.notEqual(originalRefresh, rotatedRefresh);
  cookies.set('tg_refresh', originalRefresh);
  await send('/auth/refresh', 401);
  cookies.set('tg_refresh', rotatedRefresh);
  await send('/auth/refresh', 401);
  await send('/auth/me', 401, undefined, 'GET');

  await send('/auth/login', 200, credentials);
  await send('/auth/forgot-password', 200, { email });
  const reset = await localToken('reset-password');
  const newPassword = 'teacher-new-example-password';
  await send('/auth/reset-password', 200, { token: reset, newPassword });
  await send('/auth/me', 401, undefined, 'GET');
  await send('/auth/login', 401, credentials);
  await send('/auth/login', 200, { email, password: newPassword });
  const draft = {
    title: 'Water quality lab', description: 'Classroom lesson', role: 'Teacher',
    startDate: null, endDate: null, challenge: '', approach: '', tools: '', outcome: '', externalUrl: null,
  };
  const project = await send('/projects', 201, draft);
  const projectPath = '/projects/' + project.id;
  const fake = new FormData();
  fake.append('file', new Blob(['not a pdf']), 'fake.pdf');
  await send(projectPath + '/evidence', 400, fake);
  const pdf = new FormData();
  pdf.append('file', new Blob([await readFile('fixtures/classroom-water-quality-lab.pdf')]), 'lesson-plan.pdf');
  const evidence = await send(projectPath + '/evidence', 201, pdf);
  assert.equal(evidence.state, 'QUARANTINED');
  assert.equal(evidence.consentAt, null);
  assert.equal('bytes' in evidence, false);
  const evidencePath = projectPath + '/evidence/' + evidence.id;
  assert.ok((await send(evidencePath + '/consent', 200, { consent: true }, 'PATCH')).consentAt);
  const analysis = await send(evidencePath + '/analyze', 202);
  assert.equal((await send(evidencePath + '/analyze', 202)).id, analysis.id);
  const jobPath = '/ai/jobs/' + analysis.id;
  let job = analysis;
  for (let attempt = 0; attempt < 12 && ['QUEUED', 'PROCESSING'].includes(job.status); attempt++) {
    await delay(1000);
    job = await send(jobPath, 200, undefined, 'GET');
  }
  assert.equal(job.status, 'SUCCEEDED');
  const layout = { analysisId: analysis.id, theme: 'editorial', firstSection: 'skills' };
  const publicUrl = api + '/api/v1/public/portfolios/maya-' + id;
  await send('/portfolio/preview', 409, layout);
  assert.equal((await fetch(publicUrl)).status, 404);
  const review = { decisions: job.result.skills.map((skill, index) => ({ index, action: 'accept' })), draft: job.result.draft, approve: true };
  await send(jobPath + '/review', 400, { ...review, decisions: [] }, 'PATCH');
  const approved = await send(jobPath + '/review', 200, review, 'PATCH');
  assert.ok(approved.review.approve);
  assert.deepEqual(approved.result, job.result);
  const details = { headline: 'Science teacher', bio: 'I teach hands-on science.', experience: ['Oakridge Middle School'], education: [], certifications: [], achievements: [], links: [] };
  assert.deepEqual((await send('/me/profile/details', 200, details, 'PATCH')).details, details);
  const skill = await send('/me/skills/manual', 201, { name: 'Facilitation' });
  assert.equal((await send('/me/skills/manual', 201, { name: 'facilitation' })).id, skill.id);
  const skillList = await send('/me/skills', 200, undefined, 'GET');
  assert.equal(skillList.manual.length, 1);
  assert.ok(skillList.extracted.every(item => item.status === 'EVIDENCE_BACKED'));
  const feedback = await send('/me/portfolio-feedback', 200, undefined, 'GET');
  assert.equal(feedback.criteria.reduce((sum, item) => sum + item.weight, 0), 100);
  assert.equal(feedback.score, feedback.criteria.filter(item => item.met).reduce((sum, item) => sum + item.weight, 0));
  assert.equal((await send('/me/settings/preferences', 200, { emailUpdates: true }, 'PATCH')).emailUpdates, true);
  const exported = await send('/me/settings/export', 200);
  assert.equal(exported.account.email, email);
  assert.equal('passwordHash' in exported.account, false);
  assert.equal('bytes' in exported.account.projects[0].evidence[0], false);
  const ownerSettings = await send('/me/settings', 200, undefined, 'GET');
  const ownerSession = ownerSettings.sessions[0].id;
  assert.equal((await send('/me/profile/slug-availability?slug=maya-' + id, 200, undefined, 'GET')).available, true);
  const introductionPreview = await send('/portfolio/preview', 200, {
    ...layout, theme: 'forest', includeIntroduction: true,
  });
  assert.deepEqual(introductionPreview.introduction, { headline: details.headline, bio: details.bio });
  assert.equal(introductionPreview.theme, 'forest');
  const preview = await send('/portfolio/preview', 200, layout);
  assert.equal('introduction' in preview, false);
  await send('/portfolio/publish', 409, { ...layout, previewToken: '0'.repeat(64) });
  await send('/portfolio/publish', 200, { ...layout, previewToken: preview.previewToken });
  const publicResponse = await fetch(publicUrl);
  assert.equal(publicResponse.status, 200);
  assert.equal(publicResponse.headers.get('cache-control'), 'no-store');
  const published = await publicResponse.json();
  assert.deepEqual(Object.keys(published).sort(), [
    'caseStudy', 'firstSection', 'name', 'profession', 'skills', 'slug', 'specialization', 'theme', 'title',
  ]);
  assert.equal(published.title, draft.title);
  await send('/portfolio/publication', 204, undefined, 'DELETE');
  assert.equal((await fetch(publicUrl)).status, 404);
  await send('/portfolio/publish', 200, { ...layout, previewToken: preview.previewToken });
  await send('/admin/overview', 403, undefined, 'GET');
  await send('/admin/taxonomy', 403, { kind: 'SKILL', name: 'Blocked skill', active: true });
  const professionalCookies = new Map(cookies);
  cookies.clear();
  await send('/public/portfolios/maya-' + id + '/reports', 201, {
    target: 'CASE_STUDY', reason: 'PRIVACY', details: 'Synthetic report for moderation smoke test.',
  });
  output = '';
  const adminCredentials = { email: 'admin-' + id + '@example.test', password };
  await send('/auth/register', 201, { ...adminCredentials, name: 'Smoke Admin' });
  await send('/auth/verify-email', 200, { token: await localToken('verify-email') });
  const smokeAdmin = await db.user.update({ where: { email: adminCredentials.email }, data: { role: 'ADMIN' } });
  smokeAdminId = smokeAdmin.id;
  await send('/auth/login', 200, adminCredentials);
  assert.equal((await send('/admin/overview', 200, undefined, 'GET')).role, 'ADMIN');
  const entry = await send('/admin/taxonomy', 201, { kind: 'SKILL', name: 'Smoke skill ' + id, active: true });
  await send('/admin/taxonomy', 409, { kind: 'SKILL', name: 'SMOKE SKILL ' + id, active: true });
  await send('/admin/taxonomy/' + entry.id, 200, { kind: 'SKILL', name: entry.name, active: false }, 'PATCH');
  const accounts = await send('/admin/users?q=' + encodeURIComponent(email), 200, undefined, 'GET');
  const account = accounts.find(item => item.email === email);
  assert.ok(account);
  assert.equal('passwordHash' in account, false);
  await send('/admin/users/' + account.id, 403, { action: 'grant-admin', reason: 'Unauthorized test grant' }, 'PATCH');
  const reports = await send('/admin/reports', 200, undefined, 'GET');
  const report = reports.find(item => item.slug === 'maya-' + id);
  assert.ok(report);
  await send('/admin/reports/' + report.id, 200, { action: 'unpublish', reason: 'Verified synthetic privacy concern' }, 'PATCH');
  const audit = await send('/admin/audit', 200, undefined, 'GET');
  assert.ok(audit.some(item => item.action === 'REPORT_UNPUBLISHED' && item.target === report.id));
  assert.equal((await fetch(publicUrl)).status, 404);
  cookies.clear();
  for (const [name, value] of professionalCookies) cookies.set(name, value);
  await send('/portfolio/publish', 409, { ...layout, previewToken: preview.previewToken });
  assert.equal((await send(evidencePath + '/consent', 200, { consent: false }, 'PATCH')).consentAt, null);
  await send(jobPath, 404, undefined, 'GET');
  assert.equal((await fetch(publicUrl)).status, 404);

  const ownerCookies = new Map(cookies);
  cookies.clear();
  output = '';
  const other = { email: 'other-' + id + '@example.test', password };
  await send('/auth/register', 201, { ...other, name: 'Other Teacher' });
  await send('/auth/verify-email', 200, { token: await localToken('verify-email') });
  await send('/auth/login', 200, other);
  await send(projectPath, 404, undefined, 'GET');
  assert.equal((await send('/me/profile/slug-availability?slug=maya-' + id, 200, undefined, 'GET')).available, false);
  await send('/me/settings/sessions/' + ownerSession, 204, undefined, 'DELETE');
  await send('/me/skills/manual/' + skill.id, 204, undefined, 'DELETE');
  await send(evidencePath, 404, undefined, 'DELETE');
  cookies.clear();
  for (const [name, value] of ownerCookies) cookies.set(name, value);
  assert.equal((await send('/me/settings', 200, undefined, 'GET')).sessions[0].id, ownerSession);
  assert.equal((await send('/me/skills', 200, undefined, 'GET')).manual[0].id, skill.id);
  await send(evidencePath, 204, undefined, 'DELETE');
  assert.deepEqual((await send(projectPath, 200, undefined, 'GET')).evidence, []);
  await send(projectPath + '/archive', 200);
  await send(projectPath, 409, draft, 'PATCH');
  await send('/auth/logout', 200);
  await send('/auth/me', 401, undefined, 'GET');
  await send('/auth/login', 200, { email, password: newPassword });
  await send('/me/settings/close-account', 403, { confirmation: 'DELETE', password });
  await send('/me/settings/close-account', 200, { confirmation: 'DELETE', password: newPassword });
  await send('/auth/me', 401, undefined, 'GET');
  await send('/auth/login', 401, { email, password: newPassword });
  console.log('Account-to-publication and workspace smoke test passed.');
} finally {
  server.kill();
  await stopped;
  try {
    if (smokeAdminId) await db.user.update({ where: { id: smokeAdminId }, data: { role: 'PROFESSIONAL' } });
  } finally { await db.$disconnect(); }
}
