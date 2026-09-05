import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import { renderUi } from './helpers';

describe('consumer app journeys', () => {
  it('goes welcome → login → explore → search cancel → back to explore', async () => {
    const { user } = renderUi(<App />);

    expect(screen.getByRole('heading', { name: /Welcome to TalkieNest/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Login$/i }));

    fireEvent.change(screen.getByPlaceholderText(/Enter your name/i), { target: { value: 'Jordan' } });
    fireEvent.submit(screen.getByPlaceholderText(/Enter your name/i).closest('form')!);

    expect(screen.getByText('Find Your Match')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /START SEARCHING/i }));
    expect(screen.getByText(/SEARCHING FOR FRIENDS/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /CANCEL SEARCH/i }));
    expect(screen.getByText('Find Your Match')).toBeInTheDocument();
  });

  it('signs up, matches into chat, and reset returns to welcome', async () => {
    vi.useFakeTimers();
    renderUi(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Sign Up/i }));
    fireEvent.change(screen.getByPlaceholderText('Alex Rivers'), { target: { value: 'Taylor' } });
    fireEvent.submit(screen.getByPlaceholderText('Alex Rivers').closest('form')!);

    expect(screen.getByText('Find Your Match')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /START SEARCHING/i }));

    await act(async () => {
      vi.advanceTimersByTime(3200);
    });

    expect(screen.getByPlaceholderText(/Paighaam likhain/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /SKIP FRIEND/i })).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Reset Simulation State'));
    expect(screen.getByRole('heading', { name: /Welcome to TalkieNest/i })).toBeInTheDocument();
  });

  it('logs out from explore back to the login screen', async () => {
    const { user } = renderUi(<App />);
    await user.click(screen.getByRole('button', { name: /^Login$/i }));
    fireEvent.change(screen.getByPlaceholderText(/Enter your name/i), { target: { value: 'Riley' } });
    fireEvent.submit(screen.getByPlaceholderText(/Enter your name/i).closest('form')!);

    await user.click(screen.getByTitle('Open Menu'));
    await user.click(screen.getByRole('button', { name: /End Identity Session \(Logout\)/i }));
    await user.click(screen.getByRole('button', { name: /Haan, Safely Log Out/i }));
    expect(screen.getByPlaceholderText(/Enter your name/i)).toBeInTheDocument();
  });
});
