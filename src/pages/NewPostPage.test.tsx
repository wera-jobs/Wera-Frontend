import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { jsonResponse, mockApi, renderApp } from '../test/render';
import NewPostPage from './NewPostPage';

const body = 'I faked two references and it worked. '.repeat(8);

describe('NewPostPage', () => {
  it('shows why moderation refused a post', async () => {
    mockApi({
      'POST /api/posts': () =>
        jsonResponse(422, { error: 'This post advises faking references.', categories: ['unethical'] }),
    });
    renderApp(<NewPostPage />);
    const publish = screen.getByRole('button', { name: 'Publish' });
    expect(publish).toBeDisabled();

    await userEvent.type(screen.getByLabelText('Title'), 'How I got past reference checks');
    await userEvent.click(screen.getByLabelText('Post body'));
    await userEvent.paste(body);
    await userEvent.click(screen.getByRole('button', { name: '#interviews' }));
    expect(publish).toBeEnabled();
    await userEvent.click(publish);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Not published');
    expect(alert).toHaveTextContent('This post advises faking references.');
  });

  it('previews the formatted post', async () => {
    mockApi({});
    renderApp(<NewPostPage />);
    await userEvent.click(screen.getByLabelText('Post body'));
    await userEvent.paste('## Heading\n\n- a point');
    expect(screen.getByRole('heading', { level: 1, name: 'Write a post' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Write/ })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: /Preview/ }));
    expect(screen.getByRole('button', { name: /Preview/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { name: 'Heading' })).toBeInTheDocument();
  });

  it('asks before a draft is left behind', async () => {
    mockApi({});
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderApp(<NewPostPage />, { path: '/community/new' });
    await userEvent.type(screen.getByLabelText('Title'), 'A draft');
    await userEvent.click(screen.getAllByRole('link')[0]);
    expect(confirm).toHaveBeenCalledTimes(1);
  });
});
