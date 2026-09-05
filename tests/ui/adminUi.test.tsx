import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AdminApp from '../../src/admin/AdminApp';
import AdminLogin from '../../src/admin/components/AdminLogin';
import AdminLayout, { ConfirmDialog, EmptyState } from '../../src/admin/components/AdminLayout';
import { jsonResponse, renderUi, sampleStats, stubFetch } from './helpers';

describe('AdminLogin', () => {
  it('validates an empty key and clears the error while typing', async () => {
    const { user } = renderUi(<AdminLogin onLogin={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: /Sign In/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Enter your admin key/i);

    await user.type(screen.getByPlaceholderText(/X-Admin-Key value/i), 'x');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows an invalid-key error, then succeeds and disables the button while verifying', async () => {
    const onLogin = vi.fn();
    const queue: Array<(value: ReturnType<typeof jsonResponse>) => void> = [];
    stubFetch(async (url) => {
      if (!url.includes('/stats')) return jsonResponse({}, 404);
      return new Promise((resolve) => {
        queue.push(resolve);
      });
    });

    renderUi(<AdminLogin onLogin={onLogin} />);
    const input = screen.getByPlaceholderText(/X-Admin-Key value/i);
    fireEvent.change(input, { target: { value: 'wrong' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Verifying/i })).toBeDisabled();
    });
    await waitFor(() => expect(queue).toHaveLength(1));
    queue[0](jsonResponse({ error: 'nope' }, 401));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Invalid admin key/i);
    });
    expect(onLogin).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'good-key-16chars' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.submit(input.closest('form')!);
    await waitFor(() => expect(queue).toHaveLength(2));
    queue[1](jsonResponse(sampleStats));
    await waitFor(() => expect(onLogin).toHaveBeenCalledWith('good-key-16chars'));
  });

  it('rejects a 200 response that is not admin stats (SPA HTML fallback)', async () => {
    stubFetch(async () => jsonResponse({}));
    const onLogin = vi.fn();
    renderUi(<AdminLogin onLogin={onLogin} />);
    fireEvent.change(screen.getByPlaceholderText(/X-Admin-Key value/i), { target: { value: 'any-key-16chars' } });
    fireEvent.submit(screen.getByPlaceholderText(/X-Admin-Key value/i).closest('form')!);
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Invalid admin key/i);
    });
    expect(onLogin).not.toHaveBeenCalled();
  });
});

describe('AdminLayout', () => {
  it('navigates pages, refreshes, opens the mobile menu, and logs out', async () => {
    const onNavigate = vi.fn();
    const onLogout = vi.fn();
    const onRefresh = vi.fn();
    const { user } = renderUi(
      <AdminLayout
        page="dashboard"
        onNavigate={onNavigate}
        onLogout={onLogout}
        onRefresh={onRefresh}
        refreshing={false}
      >
        <p>Dashboard body</p>
      </AdminLayout>,
    );

    expect(screen.getByText('Dashboard body')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Users$/i }));
    expect(onNavigate).toHaveBeenCalledWith('users');

    await user.click(screen.getByRole('button', { name: /Refresh/i }));
    expect(onRefresh).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /^Logout$/i }));
    expect(onLogout).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /Open navigation/i }));
    await user.click(screen.getByRole('button', { name: /^Reports$/i }));
    expect(onNavigate).toHaveBeenCalledWith('reports');
  });

  it('disables refresh while a reload is in flight', () => {
    renderUi(
      <AdminLayout
        page="users"
        onNavigate={vi.fn()}
        onLogout={vi.fn()}
        onRefresh={vi.fn()}
        refreshing
      >
        <p>busy</p>
      </AdminLayout>,
    );
    expect(screen.getByRole('button', { name: /Refresh/i })).toBeDisabled();
  });

  it('renders empty and confirm dialog states', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const { user } = renderUi(
      <>
        <EmptyState message="Nothing here" />
        <ConfirmDialog
          open
          title="Ban user?"
          message="This cannot be undone."
          danger
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
      </>,
    );

    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    expect(screen.getByText('Ban user?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Cancel/i }));
    expect(onCancel).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Confirm/i }));
    expect(onConfirm).toHaveBeenCalled();
  });
});

describe('AdminApp', () => {
  function mockAdminBackend(options?: { failLoad?: boolean; validKey?: string }) {
    const validKey = options?.validKey ?? 'ok-admin-key';
    stubFetch(async (url, init) => {
      const headers = (init?.headers || {}) as Record<string, string>;
      if (headers['X-Admin-Key'] !== validKey) {
        return jsonResponse({ error: 'Invalid admin key' }, 401);
      }
      if (options?.failLoad && !url.includes('/stats')) {
        return jsonResponse({ error: 'backend down' }, 500);
      }
      if (url.includes('/stats')) return sampleStats;
      if (url.includes('/verifications')) return { users: [] };
      if (url.includes('/users')) return { users: [], total: 0 };
      if (url.includes('/reports')) return { reports: [] };
      if (url.includes('/transactions')) return { transactions: [] };
      if (url.includes('/audit-log')) return { entries: [] };
      return jsonResponse({ error: 'missing' }, 404);
    });
  }

  it('stays on login until a valid key is entered, then shows dashboard stats', async () => {
    mockAdminBackend();
    const { user } = renderUi(<AdminApp />);
    expect(screen.getByRole('heading', { name: /TalkieNest Admin/i })).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/X-Admin-Key value/i), { target: { value: 'ok-admin-key' } });
    fireEvent.submit(screen.getByPlaceholderText(/X-Admin-Key value/i).closest('form')!);

    await waitFor(() => {
      expect(screen.getByText('Total Users')).toBeInTheDocument();
    });
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getAllByText('Pending Verifications').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /^Users$/i }));
    expect(screen.getByText(/No users found/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Reports$/i }));
    expect(screen.getByText(/No reports — all clear/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Purchases$/i }));
    expect(screen.getByText(/No purchases yet/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Audit Log$/i }));
    expect(screen.getByText(/No admin actions recorded yet/i)).toBeInTheDocument();
  });

  it('shows a load error, then clears it after a successful refresh', async () => {
    let failExtras = true;
    stubFetch(async (url, init) => {
      const headers = (init?.headers || {}) as Record<string, string>;
      if (headers['X-Admin-Key'] !== 'k') {
        return jsonResponse({ error: 'Invalid admin key' }, 401);
      }
      if (url.includes('/stats')) return sampleStats;
      if (failExtras) return jsonResponse({ error: 'backend down' }, 500);
      if (url.includes('/verifications')) return { users: [] };
      if (url.includes('/users')) return { users: [], total: 0 };
      if (url.includes('/reports')) return { reports: [] };
      if (url.includes('/transactions')) return { transactions: [] };
      if (url.includes('/audit-log')) return { entries: [] };
      return jsonResponse({});
    });

    renderUi(<AdminApp />);
    fireEvent.change(screen.getByPlaceholderText(/X-Admin-Key value/i), { target: { value: 'k' } });
    fireEvent.submit(screen.getByPlaceholderText(/X-Admin-Key value/i).closest('form')!);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/backend down/i);
    });

    failExtras = false;
    fireEvent.click(screen.getByRole('button', { name: /Refresh/i }));
    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByText('Total Users')).toBeInTheDocument();
    });
  });
});
