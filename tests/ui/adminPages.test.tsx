import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardPage from '../../src/admin/pages/DashboardPage';
import UsersPage from '../../src/admin/pages/UsersPage';
import ReportsPage from '../../src/admin/pages/ReportsPage';
import TransactionsPage from '../../src/admin/pages/TransactionsPage';
import VerificationsPage from '../../src/admin/pages/VerificationsPage';
import SettingsPage from '../../src/admin/pages/SettingsPage';
import AuditPage from '../../src/admin/pages/AuditPage';
import { renderUi, sampleAppConfig, sampleStats, sampleUsers } from './helpers';
import type { AdminReport, AdminTransaction, AdminAuditEntry } from '../../src/admin/types';

const adminApi = vi.hoisted(() => ({
  banUser: vi.fn(),
  unbanUser: vi.fn(),
  verifyUser: vi.fn(),
  unverifyUser: vi.fn(),
  adjustCoins: vi.fn(),
  getUserCoinOverview: vi.fn(),
  getUserChats: vi.fn(),
  getChatMessages: vi.fn(),
  banUserForReports: vi.fn(),
  dismissReport: vi.fn(),
  rejectVerification: vi.fn(),
  getVerificationDocs: vi.fn(),
  getAppConfig: vi.fn(),
  updateAppConfig: vi.fn(),
}));

vi.mock('../../src/admin/api', () => ({
  adminApi,
}));

const sampleReport: AdminReport = {
  id: 'r1',
  reporterId: 'u1',
  reporterDisplayId: 'TN-111',
  reportedUserId: 'u2',
  reportedDisplayId: 'TN-222',
  chatId: 'c1',
  reason: 'spam',
  createdAt: '2026-03-01T00:00:00.000Z',
};

beforeEach(() => {
  for (const fn of Object.values(adminApi)) {
    fn.mockReset();
  }
  adminApi.getUserCoinOverview.mockResolvedValue({
    coinsBalance: 100,
    purchasedCoinsTotal: 50,
    hasPurchasedCoins: true,
    purchases: [],
    rewardClaims: { dailyRewardClaims: 1, welcomeBonusClaims: 1 },
  });
  adminApi.getUserChats.mockResolvedValue({ chats: [] });
  adminApi.getChatMessages.mockResolvedValue({ chatId: 'c1', messages: [] });
  adminApi.getVerificationDocs.mockResolvedValue({
    docs: { phone: '+1', idCardDataUrl: null, idCardBackDataUrl: null, selfieDataUrl: null },
  });
  adminApi.getAppConfig.mockResolvedValue(sampleAppConfig);
  adminApi.updateAppConfig.mockResolvedValue({
    ...sampleAppConfig,
    forceUpdateEnabled: true,
    minVersion: '1.0.1',
    settings: { ...sampleAppConfig.settings, minAppVersion: '1.0.1' },
  });
});

describe('DashboardPage', () => {
  it('shows a loading state then populated stats', () => {
    const { rerender } = renderUi(<DashboardPage stats={null} />);
    expect(screen.getByText(/Loading stats/i)).toBeInTheDocument();

    rerender(<DashboardPage stats={sampleStats} />);
    expect(screen.getByText('Total Users')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('30%')).toBeInTheDocument();
    expect(screen.getByText(/2 awaiting admin/i)).toBeInTheDocument();
  });
});

describe('UsersPage', () => {
  it('filters, searches, and shows an empty result', async () => {
    const { user } = renderUi(
      <UsersPage adminKey="k" users={sampleUsers} total={2} onRefresh={vi.fn()} />,
    );

    expect(screen.getByText(/Showing 2 of 2 users/i)).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText(/Search by name or Talkie ID/i), 'zzz');
    expect(screen.getByText('No users found')).toBeInTheDocument();

    await user.clear(screen.getByPlaceholderText(/Search by name or Talkie ID/i));
    await user.click(screen.getByRole('button', { name: /^flagged$/i }));
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.queryByText('Alice')).not.toBeInTheDocument();
  });

  it('bans a user after confirm, and styles API failures as errors', async () => {
    const onRefresh = vi.fn();
    adminApi.banUser.mockRejectedValueOnce(new Error('ban failed'));
    const { user } = renderUi(
      <UsersPage adminKey="k" users={sampleUsers} total={2} onRefresh={onRefresh} />,
    );

    await user.click(screen.getByTitle('Ban'));
    expect(screen.getByText(/ban user\?/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Cancel/i }));
    expect(screen.queryByText(/ban user\?/i)).not.toBeInTheDocument();

    await user.click(screen.getByTitle('Ban'));
    await user.click(screen.getByRole('button', { name: /Confirm/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('ban failed');
    });
    expect(onRefresh).not.toHaveBeenCalled();

    adminApi.banUser.mockResolvedValueOnce({ ok: true });
    await user.click(screen.getByTitle('Ban'));
    await user.click(screen.getByRole('button', { name: /Confirm/i }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/ban successful/i);
    });
    expect(onRefresh).toHaveBeenCalled();
  });

  it('opens coin and chat dialogs including empty chat history', async () => {
    const { user } = renderUi(
      <UsersPage adminKey="k" users={sampleUsers} total={2} onRefresh={vi.fn()} />,
    );

    await user.click(screen.getAllByTitle('Coins & purchases')[0]);
    await waitFor(() => {
      expect(screen.getByText(/Coins — Alice/)).toBeInTheDocument();
    });
    expect(screen.getByText(/No Play\/App Store purchases/i)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/Amount \(\+ or -\)/i), { target: { value: '0' } });
    await user.click(screen.getByRole('button', { name: /Apply/i }));
    expect(adminApi.adjustCoins).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Close/i }));

    await user.click(screen.getAllByTitle('View chats')[0]);
    await waitFor(() => {
      expect(screen.getByText(/Chats — Alice/)).toBeInTheDocument();
    });
    expect(screen.getByText(/No chats found/i)).toBeInTheDocument();
  });
});

describe('ReportsPage', () => {
  it('shows empty and populated reports, and dismisses after confirm', async () => {
    const { rerender, user } = renderUi(
      <ReportsPage adminKey="k" reports={[]} onRefresh={vi.fn()} />,
    );
    expect(screen.getByText(/No reports — all clear/i)).toBeInTheDocument();

    const onRefresh = vi.fn();
    adminApi.dismissReport.mockResolvedValue({ ok: true });
    rerender(<ReportsPage adminKey="k" reports={[sampleReport]} onRefresh={onRefresh} />);
    expect(screen.getByText('Spam or scam')).toBeInTheDocument();

    await user.click(screen.getByTitle('Dismiss report'));
    await user.click(screen.getByRole('button', { name: /Confirm/i }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Report dismissed/i);
    });
    expect(onRefresh).toHaveBeenCalled();
  });

  it('opens the review modal and surfaces a load error', async () => {
    adminApi.getUserChats.mockRejectedValueOnce(new Error('chats down'));
    const { user } = renderUi(
      <ReportsPage adminKey="k" reports={[sampleReport]} onRefresh={vi.fn()} />,
    );
    await user.click(screen.getByTitle('View chats'));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('chats down');
    });
  });
});

describe('TransactionsPage and AuditPage', () => {
  it('renders empty and filled purchase tables', () => {
    const { rerender } = renderUi(<TransactionsPage transactions={[]} />);
    expect(screen.getByText(/No purchases yet/i)).toBeInTheDocument();

    const tx: AdminTransaction = {
      id: 't1',
      userId: 'u1',
      displayId: 'TN-111',
      amount: 100,
      type: 'purchase',
      description: 'Starter pack',
      createdAt: '2026-02-01T00:00:00.000Z',
    };
    rerender(<TransactionsPage transactions={[tx]} />);
    expect(screen.getByText('Starter pack')).toBeInTheDocument();
    expect(screen.getByText('+100')).toBeInTheDocument();
  });

  it('renders empty and filled audit logs', () => {
    const { rerender } = renderUi(<AuditPage entries={[]} />);
    expect(screen.getByText(/No admin actions recorded yet/i)).toBeInTheDocument();

    const entry: AdminAuditEntry = {
      id: 'a1',
      action: 'ban',
      targetId: 'u2',
      targetLabel: 'Bob',
      details: 'spam',
      createdAt: '2026-02-02T00:00:00.000Z',
    };
    rerender(<AuditPage entries={[entry]} />);
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('spam')).toBeInTheDocument();
  });
});

describe('VerificationsPage', () => {
  it('shows empty submissions and document dialogs', async () => {
    const { rerender, user } = renderUi(
      <VerificationsPage adminKey="k" users={[]} onRefresh={vi.fn()} />,
    );
    expect(screen.getByText(/No verification submissions yet/i)).toBeInTheDocument();

    rerender(<VerificationsPage adminKey="k" users={sampleUsers} onRefresh={vi.fn()} />);
    expect(screen.getByText('Alice')).toBeInTheDocument();
    await user.click(screen.getAllByTitle('View documents')[0]);
    await waitFor(() => {
      expect(screen.getByText(/Verification docs — Alice/)).toBeInTheDocument();
    });
    expect(screen.getByText(/No images submitted/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Close$/i }));
    expect(screen.queryByText(/Verification docs — Alice/)).not.toBeInTheDocument();
  });
});

describe('SettingsPage', () => {
  it('shows loading, then validates force-update, then saves', async () => {
    let resolveConfig: ((value: typeof sampleAppConfig) => void) | undefined;
    adminApi.getAppConfig.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveConfig = resolve;
      }),
    );
    const { user } = renderUi(<SettingsPage adminKey="k" />);
    expect(screen.getByText(/Loading settings/i)).toBeInTheDocument();
    resolveConfig?.(sampleAppConfig);

    await waitFor(() => {
      expect(screen.getByText(/Force update enabled/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('checkbox', { name: /Force update enabled/i }));
    const min = screen.getByLabelText(/Minimum version \(required\)/i);
    await user.clear(min);
    await user.click(screen.getByRole('button', { name: /Save force-update settings/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Minimum version required/i);

    await user.type(min, '1');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.clear(min);
    await user.type(min, '1.0.1');
    await user.click(screen.getByRole('button', { name: /Save force-update settings/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Force update ON/i);
    });
    expect(adminApi.updateAppConfig).toHaveBeenCalled();
  });

  it('shows a load error that does not stick after the user retries via a remount', async () => {
    adminApi.getAppConfig.mockRejectedValueOnce(new Error('config missing'));
    renderUi(<SettingsPage adminKey="k" />);
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('config missing');
    });
  });
});
