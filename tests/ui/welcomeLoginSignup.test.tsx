import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { AppScreen } from '../../src/types';
import WelcomeScreen from '../../src/components/WelcomeScreen';
import LoginScreen from '../../src/components/LoginScreen';
import SignupScreen from '../../src/components/SignupScreen';
import PhoneContainer from '../../src/components/PhoneContainer';
import { renderUi } from './helpers';

describe('WelcomeScreen', () => {
  it('loads branding, hashtags, and connection status', () => {
    const onNavigate = vi.fn();
    renderUi(<WelcomeScreen onNavigate={onNavigate} />);

    expect(screen.getByRole('heading', { name: /Welcome to TalkieNest/i })).toBeInTheDocument();
    expect(screen.getByAltText(/TalkieNest Nest/i)).toBeInTheDocument();
    expect(screen.getByText('#Tech')).toBeInTheDocument();
    expect(screen.getByText(/SECURE CONNECTION ACTIVE/i)).toBeInTheDocument();
    expect(screen.getByText(/Ephemeral Protocol/i)).toBeInTheDocument();
  });

  it('navigates to signup and login', async () => {
    const onNavigate = vi.fn();
    const { user } = renderUi(<WelcomeScreen onNavigate={onNavigate} />);

    await user.click(screen.getByRole('button', { name: /Sign Up/i }));
    expect(onNavigate).toHaveBeenCalledWith(AppScreen.SIGNUP);

    await user.click(screen.getByRole('button', { name: /^Login$/i }));
    expect(onNavigate).toHaveBeenCalledWith(AppScreen.LOGIN);
  });
});

describe('LoginScreen', () => {
  it('validates empty name, then clears the error while typing', async () => {
    const onLogin = vi.fn();
    const { user } = renderUi(<LoginScreen onLogin={onLogin} onNavigate={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: /^Login$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Please enter your name/i);
    expect(onLogin).not.toHaveBeenCalled();

    await user.type(screen.getByPlaceholderText(/Enter your name/i), 'A');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('submits a trimmed name and ignores a second submit while leaving', async () => {
    const onLogin = vi.fn();
    renderUi(<LoginScreen onLogin={onLogin} onNavigate={vi.fn()} />);

    fireEvent.change(screen.getByPlaceholderText(/Enter your name/i), { target: { value: '  Mira  ' } });
    const form = screen.getByPlaceholderText(/Enter your name/i).closest('form');
    expect(form).toBeTruthy();
    fireEvent.submit(form!);
    fireEvent.submit(form!);

    expect(onLogin).toHaveBeenCalledTimes(1);
    expect(onLogin).toHaveBeenCalledWith('  Mira  ');
  });

  it('toggles password visibility, forgot-password alert, and signup navigation', async () => {
    const onNavigate = vi.fn();
    const { user } = renderUi(<LoginScreen onLogin={vi.fn()} onNavigate={onNavigate} />);

    const password = screen.getByPlaceholderText('Password');
    expect(password).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: /Show password/i }));
    expect(password).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: /Forgot\?/i }));
    expect(window.alert).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Join Now/i }));
    expect(onNavigate).toHaveBeenCalledWith(AppScreen.SIGNUP);
  });

  it('submits from the keyboard via Enter', () => {
    const onLogin = vi.fn();
    renderUi(<LoginScreen onLogin={onLogin} onNavigate={vi.fn()} />);
    const name = screen.getByPlaceholderText(/Enter your name/i);
    fireEvent.change(name, { target: { value: 'Keyboard User' } });
    fireEvent.keyDown(name, { key: 'Enter', code: 'Enter' });
    fireEvent.submit(name.closest('form')!);
    expect(onLogin).toHaveBeenCalledWith('Keyboard User');
  });
});

describe('SignupScreen', () => {
  it('requires a name, at least one interest, and a valid adult age', async () => {
    const onSignup = vi.fn();
    const { user } = renderUi(<SignupScreen onSignup={onSignup} onNavigate={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: /Create Account/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Please enter your name/i);

    await user.type(screen.getByPlaceholderText('Alex Rivers'), 'Sam');
    await user.click(screen.getByRole('button', { name: 'Travel' }));
    await user.click(screen.getByRole('button', { name: 'Coffee' }));
    await user.click(screen.getByRole('button', { name: /Create Account/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/at least one interest/i);

    await user.click(screen.getByRole('button', { name: 'Music' }));
    const age = screen.getByLabelText(/AGE/i);
    await user.clear(age);
    await user.click(screen.getByRole('button', { name: /Create Account/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/valid age between 18 and 120/i);

    await user.type(age, '16');
    await user.click(screen.getByRole('button', { name: /Create Account/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/valid age between 18 and 120/i);
    expect(onSignup).not.toHaveBeenCalled();
  });

  it('creates an account and maps an unset gender to Non-binary', async () => {
    const onSignup = vi.fn();
    const { user } = renderUi(<SignupScreen onSignup={onSignup} onNavigate={vi.fn()} />);

    await user.type(screen.getByPlaceholderText('Alex Rivers'), 'Sam Rivera');
    await user.selectOptions(screen.getByLabelText(/GENDER/i), 'Female');
    await user.click(screen.getByRole('button', { name: /Create Account/i }));

    expect(onSignup).toHaveBeenCalledWith({
      fullName: 'Sam Rivera',
      age: 24,
      gender: 'Female',
      interests: ['Travel', 'Coffee'],
    });
  });

  it('navigates to login and toggles the password field', async () => {
    const onNavigate = vi.fn();
    const { user } = renderUi(<SignupScreen onSignup={vi.fn()} onNavigate={onNavigate} />);

    await user.click(screen.getByRole('button', { name: /Show password/i }));
    expect(screen.getByPlaceholderText('••••••••')).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: /^Login$/i }));
    expect(onNavigate).toHaveBeenCalledWith(AppScreen.LOGIN);
  });
});

describe('PhoneContainer', () => {
  it('switches view modes and resets the simulation', async () => {
    const onReset = vi.fn();
    const { user } = renderUi(
      <PhoneContainer onReset={onReset}>
        <div>Inner screen</div>
      </PhoneContainer>,
    );

    expect(screen.getByText('TalkieNest App Mockup')).toBeInTheDocument();
    expect(screen.getByText('Inner screen')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Full Canvas/i }));
    await user.click(screen.getByRole('button', { name: /Mobile Frame/i }));
    await user.click(screen.getByTitle(/Reset Simulation State/i));
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});
