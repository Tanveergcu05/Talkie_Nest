import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ChatScreen from '../../src/components/ChatScreen';
import ExploreScreen from '../../src/components/ExploreScreen';
import SearchingScreen from '../../src/components/SearchingScreen';
import { AppScreen } from '../../src/types';
import { renderUi, testFriend, testProfile } from './helpers';

describe('ExploreScreen', () => {
  it('loads match radar, interests, and starts searching', async () => {
    const onStartSearching = vi.fn();
    const { user } = renderUi(
      <ExploreScreen
        userProfile={testProfile}
        onStartSearching={onStartSearching}
        onNavigate={vi.fn()}
      />,
    );

    expect(screen.getByText('Find Your Match')).toBeInTheDocument();
    expect(screen.getByText('Enter the Nest')).toBeInTheDocument();
    expect(screen.getAllByText('Travel').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: /START SEARCHING/i }));
    expect(onStartSearching).toHaveBeenCalledTimes(1);
  });

  it('switches tabs, saves profile, and returns from the empty chats state', async () => {
    const { user } = renderUi(
      <ExploreScreen
        userProfile={{ ...testProfile }}
        onStartSearching={vi.fn()}
        onNavigate={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Profile/i }));
    expect(screen.getByText('Your Nest Identity')).toBeInTheDocument();
    const name = screen.getByDisplayValue('Alex Rivers');
    await user.clear(name);
    await user.type(name, 'Alex Updated');
    await user.click(screen.getByRole('button', { name: /Save Identity Details/i }));
    expect(screen.getByText(/Identity coordinates locked successfully/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Chats/i }));
    expect(screen.getByText('No active static threads')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Go to Radar Explore/i }));
    expect(screen.getByText('Find Your Match')).toBeInTheDocument();
  });

  it('opens the sidebar, coin modal, and logout confirmation', async () => {
    const onNavigate = vi.fn();
    const { user } = renderUi(
      <ExploreScreen
        userProfile={testProfile}
        onStartSearching={vi.fn()}
        onNavigate={onNavigate}
      />,
    );

    await user.click(screen.getByTitle('Open Menu'));
    expect(screen.getByText('TalkieNest Suite')).toBeInTheDocument();
    expect(screen.getByText(/Alex Rivers-boy/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Sikka Khareedain/i }));
    expect(screen.getByText('TalkieNest Wallet Coins')).toBeInTheDocument();
    expect(screen.getByText('Starter Coin Pack')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Cancel Payment Gateway/i }));
    expect(screen.queryByText('TalkieNest Wallet Coins')).not.toBeInTheDocument();

    await user.click(screen.getByText('420'));
    await user.click(screen.getByRole('button', { name: /Starter Coin Pack/i }));
    expect(window.alert).toHaveBeenCalled();
    expect(screen.getByText('520')).toBeInTheDocument();

    await user.click(screen.getByTitle('Open Menu'));
    await user.click(screen.getByRole('button', { name: /End Identity Session \(Logout\)/i }));
    expect(screen.getByText('End Identity Session?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Nahi, Cancel Karein/i }));
    expect(screen.queryByText('End Identity Session?')).not.toBeInTheDocument();

    await user.click(screen.getByTitle('Open Menu'));
    await user.click(screen.getByRole('button', { name: /End Identity Session \(Logout\)/i }));
    await user.click(screen.getByRole('button', { name: /Haan, Safely Log Out/i }));
    expect(onNavigate).toHaveBeenCalledWith(AppScreen.LOGIN);
  });
});

describe('SearchingScreen', () => {
  it('shows the searching heading and cancels before a match', async () => {
    vi.useFakeTimers();
    const onCancel = vi.fn();
    const onMatched = vi.fn();
    const { unmount } = renderUi(<SearchingScreen onCancel={onCancel} onMatched={onMatched} />);

    expect(screen.getByText(/SEARCHING FOR FRIENDS/i)).toBeInTheDocument();
    expect(screen.getByText('Searching')).toBeInTheDocument();
    expect(screen.getByText(/LATENCY/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /CANCEL SEARCH/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    unmount();

    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(onMatched).not.toHaveBeenCalled();
  });

  it('matches after the radar delay and does not rematch if the parent callback identity changes', async () => {
    vi.useFakeTimers();
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderUi(<SearchingScreen onCancel={vi.fn()} onMatched={first} />);

    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    rerender(<SearchingScreen onCancel={vi.fn()} onMatched={second} />);

    await act(async () => {
      vi.advanceTimersByTime(1200);
    });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(3200);
    });
    expect(second).toHaveBeenCalledTimes(1);
  });
});

describe('ChatScreen', () => {
  const renderChat = (overrides?: Partial<Parameters<typeof ChatScreen>[0]>) =>
    renderUi(
      <ChatScreen
        userProfile={testProfile}
        matchedFriend={testFriend}
        onExit={vi.fn()}
        onSkip={vi.fn()}
        {...overrides}
      />,
    );

  it('loads the matched header, history, and disables send until there is text', () => {
    renderChat();
    expect(screen.getByText('TN-48291X-girl')).toBeInTheDocument();
    expect(screen.getByText('01:30')).toBeInTheDocument();
    expect(screen.getByText(/signals kabhi save nahi hotay/i)).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/Paighaam likhain/i);
    const form = input.closest('form')!;
    const send = form.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(send).toBeDisabled();
  });

  it('blocks digits, clears the security alert, and then sends a message', async () => {
    stubChatFetch({ text: 'Peer reply here' });
    const { user } = renderChat();
    const input = screen.getByPlaceholderText(/Paighaam likhain/i);

    await user.type(input, 'Call me at 0300123');
    await user.click((input.closest('form') as HTMLFormElement).querySelector('button[type="submit"]')!);
    expect(screen.getByRole('alert')).toHaveTextContent(/numeric digits/i);
    expect(input).toHaveValue('Call me at 0300123');

    await user.clear(input);
    await user.type(input, 'No numbers here');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await user.click((input.closest('form') as HTMLFormElement).querySelector('button[type="submit"]')!);
    expect(screen.getByText('No numbers here')).toBeInTheDocument();
    expect(screen.getByText(/is encrypting/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Peer reply here')).toBeInTheDocument();
    });
    expect(screen.queryByText(/is encrypting/i)).not.toBeInTheDocument();
  });

  it('falls back when the reply request fails and still clears the encrypting indicator', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error('offline');
    }));
    const { user } = renderChat();
    const input = screen.getByPlaceholderText(/Paighaam likhain/i);
    await user.type(input, 'Hello there');
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(screen.getByText(/Ephemeral connections are indeed amazing/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/is encrypting/i)).not.toBeInTheDocument();
  });

  it('agrees into the safe zone and skips a match', async () => {
    const onSkip = vi.fn();
    const { user } = renderChat({ onSkip });

    await user.click(screen.getByRole('button', { name: /AGREE TO CONTINUE/i }));
    expect(screen.getByText('SECURE')).toBeInTheDocument();
    expect(screen.getByText(/SAFE ZONE CONNECTED/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /SKIP FRIEND/i })).not.toBeInTheDocument();

    const skipped = vi.fn();
    renderUi(
      <ChatScreen
        userProfile={testProfile}
        matchedFriend={testFriend}
        onExit={vi.fn()}
        onSkip={skipped}
      />,
    );
    await user.click(screen.getAllByRole('button', { name: /SKIP FRIEND/i })[0]);
    expect(skipped).toHaveBeenCalled();
  });

  it('opens menus, camera modal, plus tools, and delete confirmation', async () => {
    const onExit = vi.fn();
    const { user } = renderChat({ onExit });

    await user.click(screen.getByTitle('Chat options'));
    expect(screen.getByText('CONNECTION PROTOCOLS')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Delete Chat for Me/i }));
    expect(screen.getByText('Delete Chat for Me?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Cancel/i }));
    expect(screen.queryByText('Delete Chat for Me?')).not.toBeInTheDocument();

    await user.click(screen.getByTitle('Chat options'));
    await user.click(screen.getByRole('button', { name: /Delete Chat for Me/i }));
    await user.click(screen.getByRole('button', { name: /Confirm Delete/i }));
    expect(window.alert).toHaveBeenCalled();
    expect(screen.queryByText(/signals kabhi save nahi hotay/i)).not.toBeInTheDocument();

    await user.click(screen.getByTitle('Camera features (Premium)'));
    expect(screen.getByText('Premium Feature')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Close Protocol/i }));

    await user.click(screen.getByTitle('Toggle Ephemeral Menu'));
    expect(screen.getByText(/Premium Ephemeral Tools/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Voice Note/i }));
    expect(screen.getByText(/DISAPPEARING VOICE/i)).toBeInTheDocument();
  });

  it('opens view-once media once, then marks it opened', async () => {
    vi.useFakeTimers();
    renderChat();
    await act(async () => {
      fireEvent.click(screen.getByText('VIEW ONCE'));
    });
    expect(screen.getByText(/Disappearing in 5s/i)).toBeInTheDocument();

    for (let i = 0; i < 5; i += 1) {
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
    }
    expect(screen.getByText(/OPENED/i)).toBeInTheDocument();
  });

  it('exits when the 90s timer elapses unless the safe zone is locked', async () => {
    vi.useFakeTimers();
    const onExit = vi.fn();
    renderChat({ onExit });

    await act(async () => {
      vi.advanceTimersByTime(89_000);
    });
    expect(onExit).not.toHaveBeenCalled();
    expect(screen.getByText('00:01')).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(window.alert).toHaveBeenCalled();
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('does not exit after agree even if a minute passes', async () => {
    vi.useFakeTimers();
    const onExit = vi.fn();
    renderUi(
      <ChatScreen
        userProfile={testProfile}
        matchedFriend={testFriend}
        onExit={onExit}
        onSkip={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /AGREE TO CONTINUE/i }));
    await act(async () => {
      vi.advanceTimersByTime(120_000);
    });
    expect(onExit).not.toHaveBeenCalled();
    expect(screen.getByText('SECURE')).toBeInTheDocument();
  });

  it('navigates back with the header control', async () => {
    const onExit = vi.fn();
    const { user } = renderChat({ onExit });
    await user.click(screen.getByTitle('Leave chat'));
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});

function stubChatFetch(payload: { text: string }) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      json: async () => payload,
    })),
  );
}
