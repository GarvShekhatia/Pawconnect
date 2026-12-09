import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../context/AuthContext.jsx';
import { LoginPage } from '../pages/auth/LoginPage.jsx';
import { RegisterPage } from '../pages/auth/RegisterPage.jsx';
import { PasswordInput } from './PasswordInput.jsx';

describe('Reusable PasswordInput Component', () => {
  it('toggles between password and text, updates aria-label and aria-pressed, and does not submit form', () => {
    const onSubmit = vi.fn((e) => e.preventDefault());

    render(
      <form onSubmit={onSubmit}>
        <label htmlFor="pwd">Password</label>
        <PasswordInput id="pwd" name="password" />
        <button type="submit">Submit</button>
      </form>
    );

    const input = screen.getByLabelText('Password');
    const toggleBtn = screen.getByRole('button', { name: 'Show password' });

    expect(input).toHaveAttribute('type', 'password');
    expect(input.className).toContain('pr-12');
    expect(toggleBtn).toHaveAttribute('type', 'button');
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');
    expect(toggleBtn.className).toContain('h-10');
    expect(toggleBtn.className).toContain('w-10');
    expect(toggleBtn.className).toContain('focus-visible:ring-2');

    fireEvent.click(toggleBtn);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(input).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // Submitting resets visibility back to hidden
    fireEvent.submit(input.form);
    expect(input).toHaveAttribute('type', 'password');
    expect(screen.getByRole('button', { name: 'Show password' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  it('gives confirm password its own independent toggle and forwards react-hook-form ref', async () => {
    const submittedValues = [];

    function Harness() {
      const { register, handleSubmit } = useForm({
        defaultValues: { password: '', confirmPassword: '' },
      });
      return (
        <form onSubmit={handleSubmit((vals) => submittedValues.push(vals))}>
          <label htmlFor="p1">New password</label>
          <PasswordInput id="p1" {...register('password')} />
          <label htmlFor="p2">Confirm password</label>
          <PasswordInput id="p2" {...register('confirmPassword')} />
          <button type="submit">Save</button>
        </form>
      );
    }

    render(<Harness />);

    const p1 = screen.getByLabelText('New password');
    const p2 = screen.getByLabelText('Confirm password');
    const toggles = screen.getAllByRole('button', { name: 'Show password' });
    expect(toggles).toHaveLength(2);

    fireEvent.click(toggles[0]);
    expect(p1).toHaveAttribute('type', 'text');
    expect(p2).toHaveAttribute('type', 'password');

    fireEvent.change(p1, { target: { value: 'Secret123!' } });
    fireEvent.change(p2, { target: { value: 'Secret123!' } });
    fireEvent.submit(p1.form);

    await waitFor(() => expect(submittedValues).toHaveLength(1));
    expect(submittedValues[0]).toEqual({ password: 'Secret123!', confirmPassword: 'Secret123!' });
    expect(p1).toHaveAttribute('type', 'password');
    expect(p2).toHaveAttribute('type', 'password');
  });

  it('resets visibility on unmount and works on LoginPage and RegisterPage', () => {
    const authValue = {
      user: null,
      isAuthenticated: false,
      loading: false,
      login: async () => ({}),
      register: async () => ({}),
    };

    const { unmount } = render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    const loginPwd = screen.getByLabelText('Password');
    expect(loginPwd).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(loginPwd).toHaveAttribute('type', 'text');
    unmount();

    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter>
          <RegisterPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    const regPwd = screen.getByLabelText('Password');
    expect(regPwd).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(regPwd).toHaveAttribute('type', 'text');
  });
});
