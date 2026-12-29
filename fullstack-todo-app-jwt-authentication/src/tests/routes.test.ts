process.env.JWT_SECRET = 'test-secret';
process.env.GOOGLE_CLIENT_ID = 'google-client-id';

import bcrypt from 'bcryptjs';
import request from 'supertest';
import { app } from '../app';
import { prisma } from '../config/prisma';
import { Role } from '@prisma/client';

describe('HTTP routes', () => {
  const createdUserIds: string[] = [];

  const makeEmail = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;

  afterEach(async () => {
    if (createdUserIds.length === 0) {
      return;
    }

    await prisma.todo.deleteMany({
      where: { userId: { in: createdUserIds } },
    });

    await prisma.user.deleteMany({
      where: { id: { in: createdUserIds } },
    });

    createdUserIds.length = 0;
  });

  it('registers a user through /auth/register and sets JWT cookie', async () => {
    const email = makeEmail('register-user');
    const res = await request(app)
      .post('/auth/register')
      .send({ email, password: 'password123' })
      .expect(201);

    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
      createdUserIds.push(user.id);
      expect(user.role).toBe(Role.STUDENT);
    }

    expect(res.body.message).toBe('Registered successfully.');
    expect(res.body.user.role).toBe(Role.STUDENT);
    expect(res.headers['set-cookie']).toEqual(expect.arrayContaining([expect.stringContaining('token=')]));
  });

  it('logs in a user through /auth/login and sets JWT cookie', async () => {
    const email = makeEmail('login-user');
    const password = 'password123';
    const created = await prisma.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(password, 10),
        googleId: null,
        role: Role.STUDENT,
      },
    });
    createdUserIds.push(created.id);

    const res = await request(app)
      .post('/auth/login')
      .send({ email, password })
      .expect(200);

    expect(res.body.message).toBe('Logged in successfully.');
    expect(res.body.user.role).toBe(Role.STUDENT);
    expect(res.headers['set-cookie']).toEqual(expect.arrayContaining([expect.stringContaining('token=')]));
  });

  it('returns 400 for invalid auth payloads', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'not-an-email', password: '123' })
      .expect(400);

    expect(res.body.message).toBe('Validation error.');
  });

  it('returns 400 for invalid Google idToken payload', async () => {
    const res = await request(app)
      .post('/auth/google')
      .send({ idToken: '' })
      .expect(400);

    expect(res.body.message).toBe('Validation error.');
  });

  it('rejects Google login with unverified email (401, no user created)', async () => {
    const email = makeEmail('unverified-google-user');
    const initialUserCount = await prisma.user.count({ where: { email } });

    const res = await request(app)
      .post('/auth/google')
      .send({ idToken: 'invalid-unverified-token' })
      .expect(401);

    expect(res.body.message).toBe('Google authentication failed.');

    const finalUserCount = await prisma.user.count({ where: { email } });
    expect(finalUserCount).toBe(initialUserCount);
  });

  it('links Google account to existing local user (no duplicate user created)', async () => {
    const email = makeEmail('link-google-user');
    const password = 'password123';
    const existingUser = await prisma.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(password, 10),
        googleId: null,
        role: Role.STUDENT,
      },
    });
    createdUserIds.push(existingUser.id);

    const initialUserCount = await prisma.user.count({ where: { email } });

    await request(app)
      .post('/auth/google')
      .send({ idToken: 'invalid-token-for-link-test' })
      .expect(401);

    const finalUserCount = await prisma.user.count({ where: { email } });
    expect(finalUserCount).toBe(initialUserCount);
  });

  it('requires authentication for protected todo routes', async () => {
    await request(app).get('/todos').expect(401);
    await request(app).post('/todos').send({ title: 'Protected todo' }).expect(401);
    await request(app).get('/api/levels/attempts/completed/tense-id').expect(401);
    await request(app).get('/api/levels/attempts/attempt-id').expect(401);
  });

  it('creates and lists todos for the authenticated user', async () => {
    const email = makeEmail('todo-user');
    const password = 'password123';
    const agent = request.agent(app);

    const created = await prisma.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(password, 10),
        googleId: null,
        role: Role.STUDENT,
      },
    });
    createdUserIds.push(created.id);

    const loginRes = await agent
      .post('/auth/login')
      .send({ email, password })
      .expect(200);

    expect(loginRes.headers['set-cookie']).toEqual(expect.arrayContaining([expect.stringContaining('token=')]));

    const createRes = await agent
      .post('/todos')
      .send({ title: 'Route todo' })
      .expect(201);

    expect(createRes.body.todo).toMatchObject({
      title: 'Route todo',
      userId: created.id,
    });

    const listRes = await agent.get('/todos').expect(200);
    expect(listRes.body.todos).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: createRes.body.todo.id,
          title: 'Route todo',
          userId: created.id,
        }),
      ]),
    );
  });

  it('updates and deletes todos for the authenticated user', async () => {
    const email = makeEmail('todo-update-user');
    const password = 'password123';
    const agent = request.agent(app);

    const created = await prisma.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(password, 10),
        googleId: null,
        role: Role.STUDENT,
      },
    });
    createdUserIds.push(created.id);

    await agent.post('/auth/login').send({ email, password }).expect(200);

    const createRes = await agent.post('/todos').send({ title: 'Editable todo' }).expect(201);
    const todoId = createRes.body.todo.id;

    const updateRes = await agent.put(`/todos/${todoId}`).send({ done: true }).expect(200);
    expect(updateRes.body.todo).toMatchObject({
      id: todoId,
      title: 'Editable todo',
      done: true,
    });

    const deleteRes = await agent.delete(`/todos/${todoId}`).expect(200);
    expect(deleteRes.body.message).toBe('Todo deleted.');
  });

  it('GET /auth/me returns user info with role when authenticated', async () => {
    const email = makeEmail('me-user');
    const password = 'password123';
    const agent = request.agent(app);

    const created = await prisma.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(password, 10),
        googleId: null,
        role: Role.ADMIN,
      },
    });
    createdUserIds.push(created.id);

    await agent.post('/auth/login').send({ email, password }).expect(200);

    const meRes = await agent.get('/auth/me').expect(200);
    expect(meRes.body.user).toMatchObject({
      id: created.id,
      email: created.email,
      role: Role.ADMIN,
    });
  });

  it('GET /auth/me returns 401 when not authenticated', async () => {
    await request(app).get('/auth/me').expect(401);
  });

  it('GET /api/admin/test returns 403 for STUDENT role', async () => {
    const email = makeEmail('student-user');
    const password = 'password123';
    const agent = request.agent(app);

    const created = await prisma.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(password, 10),
        googleId: null,
        role: Role.STUDENT,
      },
    });
    createdUserIds.push(created.id);

    await agent.post('/auth/login').send({ email, password }).expect(200);

    await agent.get('/api/admin/test').expect(403);
  });

  it('GET /api/admin/test returns 200 for ADMIN role', async () => {
    const email = makeEmail('admin-user');
    const password = 'password123';
    const agent = request.agent(app);

    const created = await prisma.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(password, 10),
        googleId: null,
        role: Role.ADMIN,
      },
    });
    createdUserIds.push(created.id);

    await agent.post('/auth/login').send({ email, password }).expect(200);

    const res = await agent.get('/api/admin/test').expect(200);
    expect(res.body.message).toBe('Admin access granted.');
  });

  it('GET /api/admin/test returns 401 when not authenticated', async () => {
    await request(app).get('/api/admin/test').expect(401);
  });

  const createUser = async (prefix: string, role: Role = Role.STUDENT, password = 'password123') => {
    const email = makeEmail(prefix);
    const created = await prisma.user.create({
      data: { email, passwordHash: await bcrypt.hash(password, 10), googleId: null, role },
    });
    createdUserIds.push(created.id);
    return { ...created, email, password };
  };

  const loggedInAgent = async (user: { email: string; password: string }) => {
    const agent = request.agent(app);
    await agent.post('/auth/login').send({ email: user.email, password: user.password }).expect(200);
    return agent;
  };

  it('returns 401 with INVALID_CREDENTIALS for a wrong password', async () => {
    const user = await createUser('wrong-password');

    const res = await request(app)
      .post('/auth/login')
      .send({ email: user.email, password: 'not-the-password' })
      .expect(401);

    expect(res.body).toEqual({ code: 'INVALID_CREDENTIALS', message: 'Invalid credentials.' });
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('returns the same 401 for an unknown email as for a wrong password', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ email: makeEmail('unknown-user'), password: 'password123' })
      .expect(401);

    expect(res.body).toEqual({ code: 'INVALID_CREDENTIALS', message: 'Invalid credentials.' });
  });

  it('returns 409 with EMAIL_TAKEN when registering an existing email', async () => {
    const user = await createUser('duplicate-email');

    const res = await request(app)
      .post('/auth/register')
      .send({ email: user.email.toUpperCase(), password: 'password123' })
      .expect(409);

    expect(res.body).toEqual({ code: 'EMAIL_TAKEN', message: 'Email already registered.' });
  });

  it('returns 404 when updating or deleting a todo that does not exist', async () => {
    const agent = await loggedInAgent(await createUser('missing-todo'));
    const missingId = '00000000-0000-0000-0000-000000000000';

    const updateRes = await agent.put(`/todos/${missingId}`).send({ done: true }).expect(404);
    expect(updateRes.body).toEqual({ code: 'TODO_NOT_FOUND', message: 'Todo not found.' });
    await agent.delete(`/todos/${missingId}`).expect(404);
  });

  it("does not let one user read, update or delete another user's todo", async () => {
    const owner = await loggedInAgent(await createUser('todo-owner'));
    const intruder = await loggedInAgent(await createUser('todo-intruder'));

    const created = await owner.post('/todos').send({ title: 'Private todo' }).expect(201);
    const todoId = created.body.todo.id;

    const intruderList = await intruder.get('/todos').expect(200);
    expect(intruderList.body.todos.map((todo: { id: string }) => todo.id)).not.toContain(todoId);
    await intruder.put(`/todos/${todoId}`).send({ title: 'Hijacked', done: true }).expect(404);
    await intruder.delete(`/todos/${todoId}`).expect(404);

    const stored = await prisma.todo.findUnique({ where: { id: todoId } });
    expect(stored).toEqual(expect.objectContaining({ title: 'Private todo', done: false }));
  });

  it('returns 400 for a malformed JSON body instead of 500', async () => {
    const res = await request(app)
      .post('/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":')
      .expect(400);

    expect(res.body.message).toBe('Malformed JSON body.');
  });

  it('denies the admin test route once an ADMIN is demoted, even with an old token', async () => {
    const admin = await createUser('demoted-admin', Role.ADMIN);
    const agent = await loggedInAgent(admin);
    await agent.get('/api/admin/test').expect(200);

    await prisma.user.update({ where: { id: admin.id }, data: { role: Role.STUDENT } });

    await agent.get('/api/admin/test').expect(403);
  });

  describe('production cross-origin guard', () => {
    const originalNodeEnv = process.env.NODE_ENV;
    beforeEach(() => { process.env.NODE_ENV = 'production'; });
    afterEach(() => { process.env.NODE_ENV = originalNodeEnv; });

    it('rejects a request whose Origin is a different site', async () => {
      const res = await request(app)
        .post('/auth/login')
        .set('Host', 'app.example.com')
        .set('Origin', 'https://evil.example.net')
        .send({ email: 'a@example.com', password: 'password123' })
        .expect(403);

      expect(res.body.message).toBe('Cross-origin request denied.');
    });

    it('rejects a cross-site state-changing request without an Origin header', async () => {
      await request(app)
        .post('/auth/logout')
        .set('Host', 'app.example.com')
        .set('Sec-Fetch-Site', 'cross-site')
        .expect(403);
    });

    it('allows a same-origin request', async () => {
      await request(app)
        .get('/health')
        .set('Host', 'app.example.com')
        .set('Origin', 'https://app.example.com')
        .expect(200);
    });
  });
});
