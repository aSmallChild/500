import {afterEach, describe, expect, it, vi} from 'vitest';
import {cleanup, render, screen} from '@solidjs/testing-library';
import {flush, createSignal} from 'solid-js';
import Button from './ui/Button.jsx';
import Dialog from './ui/Dialog.jsx';
import {ToastRegion} from './ui/Toast.jsx';
import {clearToasts, showToast} from './ui/toasts.js';
import Table from './table/Table.jsx';
import TrickArea from './table/TrickArea.jsx';
import TurnBanner from './table/TurnBanner.jsx';

afterEach(() => {
    cleanup();
    clearToasts();
    vi.useRealTimers();
});

const players = [
    {id: 'a', name: 'Ann'},
    {id: 'b', name: 'Bo', connections: 0},
    {id: 'c', name: 'Cy'},
];

describe('Button', () => {
    it('does not fire onClick when disabled and links the reason', () => {
        const onClick = vi.fn();
        render(() => <Button disabled disabledReason="Not your turn" onClick={onClick}>Play</Button>);
        const button = screen.getByRole('button');
        button.click();
        expect(onClick).not.toHaveBeenCalled();
        expect(document.getElementById(button.getAttribute('aria-describedby')).textContent).toBe('Not your turn');
    });

    it('fires onClick when enabled', () => {
        const onClick = vi.fn();
        render(() => <Button onClick={onClick}>Go</Button>);
        screen.getByRole('button').click();
        expect(onClick).toHaveBeenCalledOnce();
    });
});

describe('Dialog', () => {
    it('renders when open and closes on Escape', async () => {
        const onClose = vi.fn();
        const [open, setOpen] = createSignal(false);
        render(() => <Dialog open={open()} modal title="Sure?" onClose={onClose}>Body</Dialog>);
        expect(screen.queryByRole('dialog')).toBeNull();
        setOpen(true);
        flush();
        const dialog = screen.getByRole('dialog');
        expect(dialog.getAttribute('aria-modal')).toBe('true');
        expect(screen.getByText('Sure?')).toBeTruthy();
        dialog.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
        expect(onClose).toHaveBeenCalledOnce();
    });
});

describe('Toast', () => {
    it('shows a toast and removes it after the timeout', () => {
        vi.useFakeTimers();
        render(() => <ToastRegion/>);
        showToast({message: 'Bad bid', kind: 'error', timeoutMs: 1000});
        flush();
        expect(screen.getByRole('alert').textContent).toContain('Bad bid');
        vi.advanceTimersByTime(1000);
        flush();
        expect(screen.queryByRole('alert')).toBeNull();
    });
});

describe('table', () => {
    it('seats opponents on the rim and marks the player to act', () => {
        render(() => <Table players={players} meId="b" currentPlayerId="c" declarerId={null}/>);
        const rim = screen.getByLabelText('Players');
        const names = [...rim.querySelectorAll('li')].map(li => li.textContent);
        expect(names).toHaveLength(2);
        expect(rim.querySelector('li[data-slot="TL"]').textContent).toContain('Cy');
        expect(rim.querySelector('li[data-slot="TR"]').textContent).toContain('Ann');
        expect(screen.getByLabelText('Cy, online')).toBeTruthy();
        expect(screen.getByLabelText('Bo, offline')).toBeTruthy();
    });

    it('trick area shows who leads when empty, and places plays', () => {
        const {unmount} = render(() => <TrickArea players={players} meId="a" plays={[]} leaderId="b"/>);
        expect(screen.getByText('Waiting for Bo to lead')).toBeTruthy();
        unmount();
        render(() => (
            <TrickArea players={players} meId="a" plays={[{playerId: 'a', text: 'S7'}]} renderPlay={p => <b>{p.text}</b>}/>
        ));
        expect(screen.getByText('S7')).toBeTruthy();
    });

    it('turn banner text by kind', () => {
        render(() => <TurnBanner kind="waitingOffline" playerName="Bo"/>);
        expect(screen.getByRole('status').textContent).toBe('Waiting for Bo (offline)');
    });
});
