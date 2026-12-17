import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { stubApi } from '../test/fixtures';
import AuthPage from './AuthPage';

function Where() {
  const { pathname, state } = useLocation() as { pathname: string; state: unknown };
  return <p>at {pathname} {JSON.stringify(state)}</p>;
}

function renderAuth(from?: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[{ pathname: '/login', state: from ? { from } : null }]}>
        <Routes>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/signup" element={<AuthPage mode="signup" />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function stubSignup() {
  let signedIn = false;
  const user = { id: 7, email: 'new@example.com', name: 'New', is_admin: false, created_at: '' };
  stubApi({
    'GET /api/auth/me': () => (signedIn ? { user } : new Response('{}', { status: 401 })),
    'GET /api/auth/config': () => ({ signup_enabled: true, mail_enabled: false }),
    'POST /api/auth/signup': () => ((signedIn = true), { user }),
  });
}

async function signUp() {
  await userEvent.click(await screen.findByRole('link', { name: 'Create an account' }));
  await userEvent.type(await screen.findByPlaceholderText('Your name'), 'New');
  await userEvent.type(screen.getByPlaceholderText('you@example.com'), 'new@example.com');
  await userEvent.type(document.querySelector('input[type=password]')!, 'a long enough password');
  await userEvent.click(screen.getByRole('button', { name: /Create|Sign up/ }));
}

describe('signing up', () => {
  it('sends a new account to setup', async () => {
    stubSignup();
    renderAuth();
    await signUp();
    expect(await screen.findByText(/^at \/welcome/)).toBeInTheDocument();
  });

  it('connects the extension first when that is why the account was made (#435)', async () => {
    stubSignup();
    renderAuth('/connect-extension');
    await signUp();
    expect(await screen.findByText('at /connect-extension {"next":"/welcome"}')).toBeInTheDocument();
  });
});
