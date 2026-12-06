import { describe, it, expect } from 'vitest';
import { render, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import TelInput from '#lib/components/input/TelInput.svelte';

describe('TelInput - Cursor Positioning Integration Tests', () => {
	const user = userEvent.setup();

	describe('Typing and Insertion', () => {
		it('should maintain cursor position when typing digits', async () => {
			const { getByTestId } = render(TelInput, { props: { value: '', country: 'US' } });
			const input = getByTestId('tel-input') as HTMLInputElement;

			await user.type(input, '2');
			expect(input.value).toBe('2');
			expect(input.selectionStart).toBe(1);

			await user.type(input, '1');
			expect(input.value).toBe('21');
			expect(input.selectionStart).toBe(2);

			await user.type(input, '5');
			expect(input.value).toBe('215');
			expect(input.selectionStart).toBe(input.value.length);
		});

		it('should skip spaces when they are auto-inserted', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US', options: { spaces: true } }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await user.type(input, '+1215456');
			expect(input.value).toBe('+1 215 456');
			expect(input.selectionStart).toBe(input.value.length);
		});

		it('should handle typing full phone number', async () => {
			const { getByTestId } = render(TelInput, { props: { value: '', country: 'US' } });
			const input = getByTestId('tel-input') as HTMLInputElement;

			await user.type(input, '2154567890');
			expect(input.value).toBe('215 456 7890');
			expect(input.selectionStart).toBe(input.value.length);
		});
	});

	describe('Backspace from Different Positions', () => {
		it('should handle backspace from end of input', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '+12154567890', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			// Wait for initial formatting
			await waitFor(() => expect(input.value).toBe('+1 215 456 7890'));

			// Move cursor to end
			await user.click(input);
			input.setSelectionRange(input.value.length, input.value.length);
			await user.keyboard('{Backspace}');
			expect(input.value).not.toBe('+1 215 456 7890');
		});

		it('should handle backspace from middle of input', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '(215) 456-7890', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await waitFor(() => expect(input.value).toBe('215 456 7890'));

			// Caret inside a digit group: "215 4|56 7890" deletes just the 4
			await user.click(input);
			input.setSelectionRange(5, 5);
			await user.keyboard('{Backspace}');

			expect(input.value).toBe('215 567 890');
			expect(input.selectionStart).toBe(4);
		});

		it('backspace after a space deletes the preceding digit', async () => {
			const { getByTestId } = render(TelInput, { props: { value: '', country: 'US' } });
			const input = getByTestId('tel-input') as HTMLInputElement;

			await user.type(input, '2154567');
			expect(input.value).toBe('215 456 7');
			input.setSelectionRange(4, 4);
			await user.keyboard('{Backspace}');

			expect(input.value).toBe('214 567');
			expect(input.selectionStart).toBe(2);
		});

		it('HU: backspace between the space and the 4 deletes the 3 in one press', async () => {
			const { getByTestId } = render(TelInput, { props: { value: '', country: 'HU' } });
			const input = getByTestId('tel-input') as HTMLInputElement;

			await user.type(input, '+36301234567');
			expect(input.value).toBe('+36 30 123 4567');
			input.setSelectionRange(11, 11);
			await user.keyboard('{Backspace}');

			expect(input.value).toBe('+36 30 124 567');
			expect(input.selectionStart).toBe(9);
		});

		it('backspace right after the dial code deletes its last digit (no exception)', async () => {
			const { getByTestId } = render(TelInput, { props: { value: '', country: 'HU' } });
			const input = getByTestId('tel-input') as HTMLInputElement;

			await user.type(input, '+36301234567');
			input.setSelectionRange(4, 4);
			await user.keyboard('{Backspace}');

			expect(input.value.replace(/\D/g, '')).toBe('3301234567');
			expect(input.value.slice(0, input.selectionStart ?? 0).replace(/[^\d+]/g, '')).toBe(
				'+3'
			);
		});
	});

	describe('Delete from Different Positions', () => {
		it('should handle delete from middle', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '2154567890', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await waitFor(() => expect(input.value).toBe('215 456 7890'));
			await user.click(input);

			// Position cursor before the first digit of the exchange ("215 |456 7890")
			input.setSelectionRange(4, 4);
			await user.keyboard('{Delete}');

			// Should delete a digit (format may shift)
			expect(input.value).not.toBe('215 456 7890');
		});

		it('delete before a space deletes the following digit', async () => {
			const { getByTestId } = render(TelInput, { props: { value: '', country: 'US' } });
			const input = getByTestId('tel-input') as HTMLInputElement;

			await user.type(input, '2154567');
			expect(input.value).toBe('215 456 7');
			input.setSelectionRange(3, 3);
			await user.keyboard('{Delete}');

			expect(input.value).toBe('215 567');
			expect(input.value.slice(0, input.selectionStart ?? 0).replace(/\D/g, '')).toBe('215');
		});

		it('HU: delete between the 3 and the space deletes the 4 in one press', async () => {
			const { getByTestId } = render(TelInput, { props: { value: '', country: 'HU' } });
			const input = getByTestId('tel-input') as HTMLInputElement;

			await user.type(input, '+36301234567');
			expect(input.value).toBe('+36 30 123 4567');
			input.setSelectionRange(10, 10);
			await user.keyboard('{Delete}');

			expect(input.value).toBe('+36 30 123 567');
			expect(input.selectionStart).toBe(11);
		});
	});

	describe('Selection and Replacement', () => {
		it('should handle selection deletion', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '2154567890', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await waitFor(() => expect(input.value).toBe('215 456 7890'));
			await user.click(input);

			// Select area code digits
			input.setSelectionRange(0, 3);
			await user.keyboard('{Backspace}');

			expect(input.value).not.toContain('215');
		});

		it('should handle selection replacement with single digit', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '2154567890', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await waitFor(() => expect(input.value).toBe('215 456 7890'));
			await user.click(input);

			// Select first two area code digits
			input.setSelectionRange(0, 2);
			await user.type(input, '7');

			expect(input.value).toContain('7');
		});

		it('should handle selection replacement with multiple digits', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '2154567890', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await waitFor(() => expect(input.value).toBe('215 456 7890'));
			await user.click(input);

			// Select the exchange digits
			input.setSelectionRange(4, 7);
			await user.type(input, '999');
			// Number is already at max valid length; additional digits should be ignored/capped.
			expect(input.value).toBe('215 456 7890');
		});
	});

	describe('Paste Operations', () => {
		it('should handle paste with formatted number', async () => {
			const { getByTestId } = render(TelInput, { props: { value: '', country: 'US' } });
			const input = getByTestId('tel-input') as HTMLInputElement;

			await user.click(input);
			await user.paste('2154567890');

			expect(input.value).toBe('215 456 7890');
			// Cursor should be at the end after paste
			expect(input.selectionStart).toBeGreaterThanOrEqual(10);
		});

		it('should handle paste in middle of existing number', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '2154567890', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await waitFor(() => expect(input.value).toBe('215 456 7890'));
			await user.click(input);
			// Select middle section
			input.setSelectionRange(4, 7);

			await user.paste('999');
			expect(input.value).not.toBe('215 456 7890');
		});
	});

	describe('Edge Cases', () => {
		it('should handle rapid typing', async () => {
			const { getByTestId } = render(TelInput, { props: { value: '', country: 'US' } });
			const input = getByTestId('tel-input') as HTMLInputElement;

			// Type digits
			await user.type(input, '2154567890');

			expect(input.value).toBe('215 456 7890');
			expect(input.selectionStart).toBe(input.value.length);
		});

		it('should handle cursor at start of input', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '(215) 456-7890', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await waitFor(() => expect(input.value).toBe('215 456 7890'));
			// Move cursor to start
			input.setSelectionRange(0, 0);
			await user.type(input, '1');

			// Should handle insertion at start
			expect(input.value.length).toBeGreaterThan(0);
		});

		it('should handle clearing entire input', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '(215) 456-7890', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await waitFor(() => expect(input.value).toBe('215 456 7890'));
			await user.click(input);
			// Select all and delete
			input.setSelectionRange(0, input.value.length);
			await user.keyboard('{Backspace}');
			expect(input.value).toBe('');
		});

		it('should handle backspace with no spaces option', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '+12154567890', country: 'US', options: { spaces: false } }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await waitFor(() => expect(input.value).toBe('+12154567890'));

			await user.click(input);
			input.setSelectionRange(input.value.length, input.value.length);
			await user.keyboard('{Backspace}');

			expect(input.value).toBe('+1215456789');
		});
	});

	describe('Multi-character edits and non-cancelable deletes', () => {
		it('keeps the caret at 0 after deleting a selection from the start', async () => {
			const { getByTestId } = render(TelInput, { props: { value: '', country: 'US' } });
			const input = getByTestId('tel-input') as HTMLInputElement;

			await user.type(input, '2015550123');
			expect(input.value).toBe('201 555 0123');
			input.setSelectionRange(0, 3);
			await user.keyboard('{Backspace}');

			expect(input.value).toBe('555 012 3');
			expect(input.selectionStart).toBe(0);
		});

		it('a non-cancelable Backspace over a space deletes the preceding digit', async () => {
			const { getByTestId } = render(TelInput, { props: { value: '', country: 'US' } });
			const input = getByTestId('tel-input') as HTMLInputElement;

			await user.type(input, '2154567');
			expect(input.value).toBe('215 456 7');
			input.setSelectionRange(4, 4);

			// Mobile keyboards: `beforeinput` can't be cancelled, so the browser deletes the space.
			input.dispatchEvent(
				new InputEvent('beforeinput', {
					bubbles: true,
					cancelable: false,
					inputType: 'deleteContentBackward'
				})
			);
			input.value = '215456 7';
			input.setSelectionRange(3, 3);
			input.dispatchEvent(
				new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' })
			);

			expect(input.value).toBe('214 567');
			expect(input.selectionStart).toBe(2);
		});
	});

	describe('Cross-browser Compatibility', () => {
		it('should handle IME input (composition)', async () => {
			const { getByTestId } = render(TelInput, { props: { value: '', country: 'US' } });
			const input = getByTestId('tel-input') as HTMLInputElement;

			// Simulate composition events (e.g., for Asian languages)
			const compositionStart = new CompositionEvent('compositionstart', { bubbles: true });
			input.dispatchEvent(compositionStart);

			await user.type(input, '21');

			const compositionEnd = new CompositionEvent('compositionend', { bubbles: true });
			input.dispatchEvent(compositionEnd);

			// Should still format correctly
			expect(input.value).toBe('21');
		});

		it('should handle touch input', async () => {
			const { getByTestId } = render(TelInput, { props: { value: '', country: 'US' } });
			const input = getByTestId('tel-input') as HTMLInputElement;

			// Simulate touch-like typing (with focus/blur)
			await input.focus();
			await user.type(input, '2154567890');
			await input.blur();

			expect(input.value).toBe('215 456 7890');
		});
	});
});
