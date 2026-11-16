import { describe, expect, it } from 'vitest';

import { demoAccount } from '../mocks/db';
import { deleteMyData, getCurrentUser, login, logout, register } from './auth';
import { listProjects } from './projects';
import { ApiError } from './client';

const demoLogin = { email: demoAccount.email, password: demoAccount.password };

describe('auth API against the mock', () => {
  it('has no current user before logging in', async () => {
    await expect(getCurrentUser()).resolves.toBeNull();
  });

  it('logs in with the demo account and keeps the session', async () => {
    const user = await login(demoLogin);

    expect(user).toMatchObject({ email: demoAccount.email, name: demoAccount.name });
    await expect(getCurrentUser()).resolves.toEqual(user);
  });

  it('rejects a wrong password', async () => {
    await expect(login({ ...demoLogin, password: 'wrong-password' })).rejects.toMatchObject({
      status: 401,
      code: 'invalid_credentials',
    });
  });

  it('registers a new account and logs it in', async () => {
    const user = await register({ name: 'Иван', email: 'ivan@primer.bg', password: 'tainaparola' });

    expect(user).toMatchObject({ name: 'Иван', email: 'ivan@primer.bg' });
    await expect(getCurrentUser()).resolves.toEqual(user);
  });

  it('does not register the same email twice', async () => {
    const error = await register({
      name: 'Друг',
      email: demoAccount.email.toUpperCase(),
      password: 'tainaparola',
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'email_taken' });
  });

  it('returns field errors for invalid registration data', async () => {
    await expect(register({ name: '', email: 'ivan', password: '123' })).rejects.toMatchObject({
      status: 400,
      code: 'validation_failed',
      fields: { name: 'required', email: 'invalid_email', password: 'too_short' },
    });
  });

  it('logs out', async () => {
    await login(demoLogin);
    await logout();

    await expect(getCurrentUser()).resolves.toBeNull();
  });

  it("deletes the person's own sites on our server, and needs a session", async () => {
    await expect(deleteMyData()).rejects.toMatchObject({ status: 401 });
    await login(demoLogin);
    expect((await listProjects()).length).toBeGreaterThan(0);
    await deleteMyData();
    expect(await listProjects()).toHaveLength(0);
  });
});
