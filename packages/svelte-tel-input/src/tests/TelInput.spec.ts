import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/svelte';
import { tick } from 'svelte';
import userEvent from '@testing-library/user-event';
import TelInput from '../lib/components/input/TelInput.svelte';
import type { DetailedValue, ValidationError } from '../lib/types';

describe('TelInput Component', () => {
	const fireUserEvent = userEvent.setup();

	const countryMatrix = [
		{
			country: 'US',
			userTyped: '+1 (215) 456-7890',
			expectedE164: '+12154567890',
			replacementTyped: '+1 215 456 7891',
			replacementE164: '+12154567891',
			inputVariants: [
				{ typed: '+12154567890', displayedAs: '+1 215 456 7890', e164: '+12154567890' }, // E.164 with +
				{ typed: '12154567890', displayedAs: '1 215 456 7890', e164: '+12154567890' }, // digits, no + (1 = NANP trunk, calling-code leak fix → national format)
				{ typed: '2154567890', displayedAs: '215 456 7890', e164: '+12154567890' } // national, no trunk
			]
		},
		{
			country: 'HU',
			userTyped: '+36 30 123 4567',
			expectedE164: '+36301234567',
			replacementTyped: '+36 30 123 4568',
			replacementE164: '+36301234568',
			inputVariants: [
				{ typed: '+3613171377', displayedAs: '+36 1 317 1377', e164: '+3613171377' }, // E.164 with +
				{ typed: '3613171377', displayedAs: '36 1 317 1377', e164: '+3613171377' }, // digits, no + (calling-code leak fix → national format)
				{ typed: '0613171377', displayedAs: '06 1 317 1377', e164: '+3613171377' }, // national + trunk (strip parens)
				{ typed: '13171377', displayedAs: '1 317 1377', e164: '+3613171377' } // national, no trunk
			]
		},
		{
			country: 'GB',
			userTyped: '+44 7947 123456',
			expectedE164: '+447947123456',
			replacementTyped: '+44 7947 123457',
			replacementE164: '+447947123457',
			inputVariants: [
				{ typed: '+447947123456', displayedAs: '+44 7947 123456', e164: '+447947123456' }, // E.164 with +
				{ typed: '07947123456', displayedAs: '07947 123456', e164: '+447947123456' }, // national + trunk (0) — typed 0 kept (D1)
				{ typed: '7947123456', displayedAs: '7947 123456', e164: '+447947123456' } // national, no trunk
			]
		}
	] as const;

	describe('Basic Functionality', () => {
		it('should render with default props', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			expect(input).toBeTruthy();
			expect(input?.type).toBe('tel');
		});

		it('should handle basic number input', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '2154567890');
			expect(input.value).toBe('215 456 7890');
		});

		it('should maintain cursor position after typing', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '215');
			expect(input.value).toBe('215');
			expect(input.selectionStart).toBe(input.value.length);
		});

		it('GG: typing a mobile number keeps the digits and stores the mobile E.164', async () => {
			const mockValueChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'GG', onValueChange: mockValueChange }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '07781123456');
			expect(input.value).toBe('07781 123456');
			expect(mockValueChange.mock.calls.at(-1)?.[0]).toBe('+447781123456');
		});

		it('GB: the typed trunk 0 stays while typing', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'GB' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '07');
			expect(input.value).toBe('07');
		});
	});

	describe('Deletion Behavior', () => {
		it('should handle backspace correctly', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '2154567890');
			expect(input.value).toBe('215 456 7890');

			await fireUserEvent.type(input, '{Backspace}');
			expect(input.value).toBe('215 456 789');
		});

		it('should handle delete key correctly', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '2154567890');
			expect(input.value).toBe('215 456 7890');
			// Position cursor on the first digit of the exchange
			input.setSelectionRange(4, 4);

			await fireUserEvent.keyboard('{Delete}');
			expect(input.value).toContain('56');
		});

		it('should handle selection deletion', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '2154567890');
			expect(input.value).toBe('215 456 7890');
			// Select the area code digits "215"
			input.setSelectionRange(0, 3);

			await fireUserEvent.keyboard('{Backspace}');
			expect(input.value).not.toContain('215');
		});
	});

	describe('Callback Handling', () => {
		it('should validate during typing when validateOn is input', async () => {
			const mockValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					options: { validateOn: 'input' },
					onValidityChange: mockValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '2154567890');

			expect(mockValidityChange).toHaveBeenCalled();
			expect(mockValidityChange.mock.calls.at(-1)?.[0]).toBe(true);
		});

		it('should mark empty as invalid on input when required is true', async () => {
			const mockValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					required: true,
					options: { validateOn: 'input' },
					onValidityChange: mockValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '215');
			await fireUserEvent.clear(input);

			expect(mockValidityChange).toHaveBeenCalled();
			expect(mockValidityChange.mock.calls.at(-1)?.[0]).toBe(false);
		});

		it('should validate only on blur when validateOn is blur', async () => {
			const mockValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					options: { validateOn: 'blur' },
					onValidityChange: mockValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '2154567890');
			expect(mockValidityChange).not.toHaveBeenCalled();

			await fireUserEvent.tab();
			expect(mockValidityChange).toHaveBeenCalled();
			expect(mockValidityChange.mock.calls.at(-1)?.[0]).toBe(true);
		});

		it('should not raise REQUIRED on blur (only on checkValidity) when validateOn is blur', async () => {
			const mockValidityChange = vi.fn();
			const { getByTestId, component } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					required: true,
					options: { validateOn: 'blur' },
					onValidityChange: mockValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.click(input);
			await fireUserEvent.tab();

			expect(mockValidityChange).not.toHaveBeenCalledWith(false, 'REQUIRED');
			expect(input.hasAttribute('aria-invalid')).toBe(false);

			expect(component.api.checkValidity()).toEqual({ valid: false, error: 'REQUIRED' });
			expect(mockValidityChange).toHaveBeenLastCalledWith(false, 'REQUIRED');
		});

		it('should keep empty as valid on blur when required is false', async () => {
			const mockValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					required: false,
					options: { validateOn: 'blur' },
					onValidityChange: mockValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.click(input);
			await fireUserEvent.tab();

			expect(mockValidityChange).toHaveBeenCalled();
			expect(mockValidityChange.mock.calls.at(-1)?.[0]).toBe(true);
		});

		it('should validate current input via api.checkValidity()', async () => {
			const mockValidityChange = vi.fn();
			const { getByTestId, component } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					options: { validateOn: 'blur' },
					onValidityChange: mockValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '2154567890');
			expect(mockValidityChange).not.toHaveBeenCalled();

			const isValid = component.api.checkValidity();
			expect(isValid).toEqual({ valid: true, error: null });
			expect(mockValidityChange).toHaveBeenCalled();
			expect(mockValidityChange.mock.calls.at(-1)?.[0]).toBe(true);
		});

		it('should invoke value, validity and details callbacks with final parsed values', async () => {
			const mockUpdateValue = vi.fn();
			const mockUpdateValid = vi.fn();
			const mockUpdateCountry = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					options: { validateOn: 'always' },
					value: '',
					country: 'US',
					onValueChange: mockUpdateValue,
					onValidityChange: mockUpdateValid,
					onCountryChange: mockUpdateCountry
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '2154567890');

			expect(input.value).toBe('215 456 7890');
			expect(mockUpdateValue).toHaveBeenCalled();
			expect(mockUpdateValid).toHaveBeenCalled();
			expect(mockUpdateCountry).not.toHaveBeenCalled();

			expect(mockUpdateValue.mock.calls.at(-1)?.[0]).toBe('+12154567890');
			expect(mockUpdateValid.mock.calls.at(-1)?.[0]).toBe(true);
			expect(mockUpdateValue.mock.calls.at(-1)?.[1]).toEqual(
				expect.objectContaining({
					e164: '+12154567890',
					isValid: true,
					countryCode: 'US'
				})
			);
		});

		it('should not switch country on partial dial code but switch on full dial code match', async () => {
			const mockUpdateCountry = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					onCountryChange: mockUpdateCountry
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+3');
			expect(mockUpdateCountry).not.toHaveBeenCalled();

			await fireUserEvent.type(input, '6');
			expect(mockUpdateCountry).toHaveBeenCalledWith('HU');
		});

		it('should ignore non-digit characters while user is typing', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '(215)abc-456 78x90');
			expect(input.value).toBe('215 456 7890');
		});
	});

	describe('validateOn: always', () => {
		it('should validate on input when validateOn is always', async () => {
			const mockValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					options: { validateOn: 'always' },
					onValidityChange: mockValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '2154567890');

			expect(mockValidityChange).toHaveBeenCalled();
			expect(mockValidityChange.mock.calls.at(-1)?.[0]).toBe(true);
		});

		it('should also validate on blur when validateOn is always (no duplicate report)', async () => {
			const mockValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					options: { validateOn: 'always' },
					onValidityChange: mockValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '2154567890');
			mockValidityChange.mockClear();

			await fireUserEvent.tab();

			// Blur re-validates, but the state is unchanged, so nothing is re-reported.
			expect(mockValidityChange).not.toHaveBeenCalled();
			expect(input.hasAttribute('aria-invalid')).toBe(false);
		});

		it('should mark empty as invalid on input when required is true and validateOn is always', async () => {
			const mockValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					required: true,
					options: { validateOn: 'always' },
					onValidityChange: mockValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '215');
			await fireUserEvent.clear(input);

			expect(mockValidityChange).toHaveBeenCalled();
			expect(mockValidityChange.mock.calls.at(-1)?.[0]).toBe(false);
		});

		it('should keep empty as valid on input when required is false and validateOn is always', async () => {
			const mockValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					required: false,
					options: { validateOn: 'always' },
					onValidityChange: mockValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '215');
			await fireUserEvent.clear(input);

			expect(mockValidityChange).toHaveBeenCalled();
			expect(mockValidityChange.mock.calls.at(-1)?.[0]).toBe(true);
		});

		it('should mark empty as invalid on blur when required is true and validateOn is always', async () => {
			const mockValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					required: true,
					options: { validateOn: 'always' },
					onValidityChange: mockValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.click(input);
			await fireUserEvent.tab();

			expect(mockValidityChange).toHaveBeenCalled();
			expect(mockValidityChange.mock.calls.at(-1)?.[0]).toBe(false);
		});

		it('should keep empty as valid on blur when required is false and validateOn is always', async () => {
			const mockValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					required: false,
					options: { validateOn: 'always' },
					onValidityChange: mockValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.click(input);
			await fireUserEvent.tab();

			expect(mockValidityChange).toHaveBeenCalled();
			expect(mockValidityChange.mock.calls.at(-1)?.[0]).toBe(true);
		});

		it('should mark partial number as invalid regardless of required when validateOn is always', async () => {
			const mockValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					required: false,
					options: { validateOn: 'always' },
					onValidityChange: mockValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '215');

			expect(mockValidityChange).toHaveBeenCalled();
			expect(mockValidityChange.mock.calls.at(-1)?.[0]).toBe(false);
		});
	});

	describe('Validation with required prop', () => {
		it('should treat empty as valid when required is false (default validateOn)', async () => {
			const mockValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					options: { validateOn: 'always' },
					value: '',
					country: 'US',
					required: false,
					onValidityChange: mockValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '215');
			await fireUserEvent.clear(input);

			expect(mockValidityChange).toHaveBeenCalled();
			expect(mockValidityChange.mock.calls.at(-1)?.[0]).toBe(true);
		});

		it('should treat empty as invalid when required is true (default validateOn)', async () => {
			const mockValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					options: { validateOn: 'always' },
					value: '',
					country: 'US',
					required: true,
					onValidityChange: mockValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '215');
			await fireUserEvent.clear(input);

			expect(mockValidityChange).toHaveBeenCalled();
			expect(mockValidityChange.mock.calls.at(-1)?.[0]).toBe(false);
		});

		it('should always invalidate non-empty partial numbers even when required is false', async () => {
			const mockValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					options: { validateOn: 'always' },
					value: '',
					country: 'US',
					required: false,
					onValidityChange: mockValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '215');

			expect(mockValidityChange).toHaveBeenCalled();
			expect(mockValidityChange.mock.calls.at(-1)?.[0]).toBe(false);
		});

		it('should return valid=true via checkValidity for empty input when required is false', async () => {
			const mockValidityChange = vi.fn();
			const { component } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					required: false,
					options: { validateOn: 'blur' },
					onValidityChange: mockValidityChange
				}
			});

			const result = component.api.checkValidity();
			expect(result).toEqual({ valid: true, error: null });
			expect(mockValidityChange).toHaveBeenCalledWith(true, null);
		});

		it('should return valid=false via checkValidity for empty input when required is true', async () => {
			const mockValidityChange = vi.fn();
			const { component } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					required: true,
					options: { validateOn: 'blur' },
					onValidityChange: mockValidityChange
				}
			});

			const result = component.api.checkValidity();
			expect(result).toEqual({ valid: false, error: 'REQUIRED' });
			expect(mockValidityChange).toHaveBeenCalledWith(false, 'REQUIRED');
		});

		it('should return valid=false via checkValidity for partial number even when not required', async () => {
			const mockValidityChange = vi.fn();
			const { getByTestId, component } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					required: false,
					options: { validateOn: 'blur' },
					onValidityChange: mockValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '215');
			mockValidityChange.mockClear();

			const result = component.api.checkValidity();
			expect(result).toEqual({ valid: false, error: 'TOO_SHORT' });
			expect(mockValidityChange).toHaveBeenCalledWith(false, 'TOO_SHORT');
		});
	});

	describe('Country change validity', () => {
		it('should be valid after country change when required is not set', async () => {
			const mockValidityChange = vi.fn();
			const { rerender } = render(TelInput, {
				props: {
					options: { validateOn: 'always' },
					value: '',
					country: 'US',
					onValidityChange: mockValidityChange
				}
			});

			await rerender({ country: 'HU' });
			expect(mockValidityChange).toHaveBeenCalledWith(true, null);
		});

		it('should be invalid after country change when required is true', async () => {
			const mockValidityChange = vi.fn();
			const { rerender } = render(TelInput, {
				props: {
					options: { validateOn: 'always' },
					value: '',
					country: 'US',
					required: true,
					onValidityChange: mockValidityChange
				}
			});

			await rerender({ country: 'HU' });
			expect(mockValidityChange).toHaveBeenCalledWith(false, 'REQUIRED');
		});

		it('should clear value and detailedValue after country change', async () => {
			const mockValueChange = vi.fn();
			const { rerender } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					onValueChange: mockValueChange
				}
			});

			await rerender({ country: 'HU' });
			expect(mockValueChange).toHaveBeenCalledWith('', null);
		});

		it('should fire onCountryChange(null) when api.reset() is called', () => {
			const mockCountryChange = vi.fn();
			const { component } = render(TelInput, {
				props: { value: '+12154567890', country: 'US', onCountryChange: mockCountryChange }
			});

			mockCountryChange.mockClear();
			component.api.reset();

			expect(mockCountryChange).toHaveBeenCalledWith(null);
		});

		it('should restore defaultCountry when api.reset() is called', () => {
			const mockCountryChange = vi.fn();
			const { component } = render(TelInput, {
				props: {
					value: '+12154567890',
					country: 'US',
					defaultCountry: 'HU',
					onCountryChange: mockCountryChange
				}
			});

			mockCountryChange.mockClear();
			component.api.reset();

			expect(mockCountryChange).toHaveBeenCalledWith('HU');
		});

		it('should reset country to null when api.reset({ country: true }) is called, ignoring defaultCountry', () => {
			const mockCountryChange = vi.fn();
			const { component } = render(TelInput, {
				props: {
					value: '+12154567890',
					country: 'US',
					defaultCountry: 'HU',
					onCountryChange: mockCountryChange
				}
			});

			mockCountryChange.mockClear();
			component.api.reset({ country: true });

			expect(mockCountryChange).toHaveBeenCalledWith(null);
		});

		it('should clear value and set country to defaultCountry after reset', () => {
			const mockCountryChange = vi.fn();
			const mockValueChange = vi.fn();
			const mockValidityChange = vi.fn();
			const { component } = render(TelInput, {
				props: {
					value: '+12154567890',
					country: 'US',
					defaultCountry: 'HU',
					onCountryChange: mockCountryChange,
					onValueChange: mockValueChange,
					onValidityChange: mockValidityChange
				}
			});

			mockCountryChange.mockClear();
			mockValueChange.mockClear();
			mockValidityChange.mockClear();
			component.api.reset();

			expect(mockCountryChange).toHaveBeenCalledWith('HU');
			expect(mockValueChange).toHaveBeenCalledWith('', null);
			expect(mockValidityChange).toHaveBeenCalledWith(true, null);
		});

		it('should not trigger callbacks when country prop does not actually change', async () => {
			const mockValidityChange = vi.fn();
			const { rerender } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					onValidityChange: mockValidityChange
				}
			});

			mockValidityChange.mockClear();
			await rerender({ country: 'US' });
			// Re-rendering with the same country should not trigger callbacks
			expect(mockValidityChange).not.toHaveBeenCalled();
		});

		it('should ignore deprecated invalidateOnCountryChange option', async () => {
			const mockValidityChange = vi.fn();
			const { rerender } = render(TelInput, {
				props: {
					options: { validateOn: 'always' },
					value: '',
					country: 'US',
					onValidityChange: mockValidityChange
				}
			});

			await rerender({ country: 'HU' });
			// Without required, should be valid regardless of invalidateOnCountryChange
			expect(mockValidityChange).toHaveBeenCalledWith(true, null);
		});
	});

	describe('Country Detection', () => {
		it('should detect country from input', async () => {
			const mockUpdateCountry = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					onCountryChange: mockUpdateCountry
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '2154567890');
			// Should NOT switch country when there is no leading '+'.
			expect(mockUpdateCountry).not.toHaveBeenCalled();

			await fireUserEvent.clear(input);
			await fireUserEvent.type(input, '+447947123456');
			expect(mockUpdateCountry).toHaveBeenCalled();
		});

		it('keeps CA for a Canadian area code added after the original list (263)', async () => {
			const onCountryChange = vi.fn();
			const onValueChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'CA', onCountryChange, onValueChange }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+12635550123');

			expect(onCountryChange).not.toHaveBeenCalledWith('US');
			const [lastValue, lastDetails] = onValueChange.mock.calls.at(-1)!;
			expect(lastValue).toBe('+12635550123');
			expect(lastDetails?.countryCode).toBe('CA');
		});
	});

	describe('lockCountry option', () => {
		it('should not switch country when lockCountry is true and a different dial code is typed', async () => {
			const mockCountryChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					options: { lockCountry: true },
					onCountryChange: mockCountryChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+447947123456');
			expect(mockCountryChange).not.toHaveBeenCalled();
		});

		it('should switch country normally when lockCountry is false', async () => {
			const mockCountryChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					options: { lockCountry: false },
					onCountryChange: mockCountryChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+447947123456');
			expect(mockCountryChange).toHaveBeenCalledWith('GB');
		});

		it('should parse number using the locked country even when dial code differs', async () => {
			const mockCountryChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'HU',
					options: { lockCountry: true },
					onCountryChange: mockCountryChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+36301234567');
			// Country should remain HU — no country change callback fired
			expect(mockCountryChange).not.toHaveBeenCalled();
		});

		it('should mark a mismatching international number invalid when lockCountry is true', async () => {
			let detailedValue: Partial<DetailedValue> | null = null;
			let valid: boolean | undefined;
			let validationError: ValidationError = null;

			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					options: { lockCountry: true },
					onValueChange: (_, nextDetailedValue) => {
						detailedValue = nextDetailedValue;
					},
					onValidityChange: (nextValid, nextError) => {
						valid = nextValid;
						validationError = nextError;
					}
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+36301234567');

			expect(valid).toBe(false);
			expect(validationError).toBe('COUNTRY_NOT_ALLOWED');
			expect(detailedValue).toMatchObject({
				countryCode: 'HU',
				isPhoneValid: true,
				isValid: false,
				validationError: 'COUNTRY_NOT_ALLOWED'
			});
		});

		it('should not switch country when value is set externally with lockCountry', async () => {
			const mockCountryChange = vi.fn();
			const { rerender } = render(TelInput, {
				props: {
					value: '+12154567890',
					country: 'US',
					options: { lockCountry: true },
					onCountryChange: mockCountryChange
				}
			});

			mockCountryChange.mockClear();
			await rerender({ value: '+447947123456' });
			expect(mockCountryChange).not.toHaveBeenCalled();
		});
	});

	describe('Formatting', () => {
		it('should format number with spaces when spaces option is true', async () => {
			const { container } = render(TelInput, {
				props: {
					options: { spaces: true },
					value: '',
					country: 'US'
				}
			});
			const input = container.querySelector('input') as HTMLInputElement;

			await fireUserEvent.type(input, '+12154567890');
			expect(input.value).toBe('+1 215 456 7890');
		});

		it('should format number without spaces when spaces option is false', async () => {
			const { container } = render(TelInput, {
				props: {
					options: { spaces: false },
					value: '',
					country: 'US'
				}
			});
			const input = container.querySelector('input') as HTMLInputElement;

			await fireUserEvent.type(input, '+12154567890');
			expect(input.value).toBe('+12154567890');
		});

		it('should reformat existing value when spaces is toggled off', async () => {
			const { container, rerender } = render(TelInput, {
				props: {
					options: { spaces: true },
					value: '+12154567890',
					country: 'US'
				}
			});
			const input = container.querySelector('input') as HTMLInputElement;

			expect(input.value).toBe('+1 215 456 7890');

			await rerender({ options: { spaces: false } });
			expect(input.value).toBe('+12154567890');
		});

		it('should reformat existing value when spaces is toggled on', async () => {
			const { container, rerender } = render(TelInput, {
				props: {
					options: { spaces: false },
					value: '+12154567890',
					country: 'US'
				}
			});
			const input = container.querySelector('input') as HTMLInputElement;

			expect(input.value).toBe('+12154567890');

			await rerender({ options: { spaces: true } });
			expect(input.value).toBe('+1 215 456 7890');
		});

		it('should reformat HU number when spaces toggled off', async () => {
			const { container, rerender } = render(TelInput, {
				props: {
					options: { spaces: true },
					value: '+36301234567',
					country: 'HU'
				}
			});
			const input = container.querySelector('input') as HTMLInputElement;

			expect(input.value).toContain(' ');

			await rerender({ options: { spaces: false } });
			expect(input.value).toBe('+36301234567');
		});
	});

	describe('External prop binding', () => {
		it('should reformat and update detailedValue when value prop changes externally', async () => {
			const mockValueChange = vi.fn();
			const { container, rerender } = render(TelInput, {
				props: {
					value: '+12154567890',
					country: 'US',
					onValueChange: mockValueChange
				}
			});
			const input = container.querySelector('input') as HTMLInputElement;
			expect(input.value).toBe('+1 215 456 7890');

			mockValueChange.mockClear();
			await rerender({ value: '+447947123456' });

			expect(input.value).toBe('+44 7947 123456');
			expect(mockValueChange.mock.calls.at(-1)?.[0]).toBe('+447947123456');
			expect(mockValueChange.mock.calls.at(-1)?.[1]).toEqual(
				expect.objectContaining({ countryCode: 'GB', isValid: true })
			);
		});

		it("should reset when value prop is set to '' externally", async () => {
			const { container, rerender } = render(TelInput, {
				props: {
					value: '+12154567890',
					country: 'US'
				}
			});
			const input = container.querySelector('input') as HTMLInputElement;
			expect(input.value).toBe('+1 215 456 7890');

			await rerender({ value: '' });

			expect(input.value).toBe('');
		});

		it('should reset input when country prop changes externally', async () => {
			const mockValueChange = vi.fn();
			const { container, rerender } = render(TelInput, {
				props: {
					value: '+12154567890',
					country: 'US',
					onValueChange: mockValueChange
				}
			});
			const input = container.querySelector('input') as HTMLInputElement;
			expect(input.value).toBe('+1 215 456 7890');

			await rerender({ country: 'HU' });

			// Clears input on external country change
			expect(input.value).toBe('');
		});

		it('should not fire callbacks when parent re-renders with identical props', async () => {
			const mockValueChange = vi.fn();
			const { rerender } = render(TelInput, {
				props: {
					value: '+12154567890',
					country: 'US',
					onValueChange: mockValueChange
				}
			});

			mockValueChange.mockClear();
			await rerender({ value: '+12154567890', country: 'US' });

			expect(mockValueChange).not.toHaveBeenCalled();
		});

		it('should not loop when internal parse normalises value', async () => {
			const mockValueChange = vi.fn();
			const { container } = render(TelInput, {
				props: {
					value: '+12154567890',
					country: 'US',
					onValueChange: mockValueChange
				}
			});
			const input = container.querySelector('input') as HTMLInputElement;

			mockValueChange.mockClear();
			// After mount, the shadow tracker should equalise with the E164 value;
			// no further value-change calls should fire spontaneously.
			expect(mockValueChange).not.toHaveBeenCalled();
			expect(input.value).toBe('+1 215 456 7890');
		});

		it('should mark as invalid when value prop is set externally to a partial/invalid number', async () => {
			const mockValidityChange = vi.fn();
			const { rerender } = render(TelInput, {
				props: {
					options: { validateOn: 'always' },
					value: '',
					country: 'US',
					onValidityChange: mockValidityChange
				}
			});

			await rerender({ value: '+1999' });

			expect(mockValidityChange).toHaveBeenCalledWith(false, 'TOO_SHORT');
		});

		it('should reflect the new country when country prop is set externally (no echo callback)', async () => {
			// When a parent drives country via a prop change, the component clears
			// the input and accepts the new country.  onCountryChange is intentionally
			// NOT echoed back to prevent parent→component→parent feedback loops.
			const mockCountryChange = vi.fn();
			const { container, rerender } = render(TelInput, {
				props: {
					value: '+12154567890',
					country: 'US',
					onCountryChange: mockCountryChange
				}
			});
			const input = container.querySelector('input') as HTMLInputElement;
			expect(input.value).toBe('+1 215 456 7890');

			mockCountryChange.mockClear();
			await rerender({ country: 'DE' });

			// Input is cleared on external country change
			expect(input.value).toBe('');
			// No echo back to avoid feedback loops
			expect(mockCountryChange).not.toHaveBeenCalled();
		});

		it('should reflect validity lifecycle: valid → invalid (external bind) → valid (external bind)', async () => {
			const mockValidityChange = vi.fn();
			const { rerender } = render(TelInput, {
				props: {
					options: { validateOn: 'always' },
					value: '+12154567890',
					country: 'US',
					onValidityChange: mockValidityChange
				}
			});

			// Initially valid — no validity-change call expected on mount with valid value
			mockValidityChange.mockClear();

			// Set to invalid via external prop
			await rerender({ value: '+1999' });
			expect(mockValidityChange).toHaveBeenCalledWith(false, 'TOO_SHORT');

			mockValidityChange.mockClear();

			// Restore a valid value via external prop
			await rerender({ value: '+12014560001' });
			expect(mockValidityChange).toHaveBeenCalledWith(true, null);
		});
	});

	describe('Selection and Cursor Behavior', () => {
		it('should handle text replacement correctly', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '2154567890');
			expect(input.value).toBe('215 456 7890');

			input.setSelectionRange(0, 3); // Select area code digits
			await fireUserEvent.keyboard('4');
			await fireUserEvent.keyboard('5');
			expect(input.value).toContain('45');
		});

		it('should maintain cursor position after space insertion', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+1');
			expect(input.value).toBe('+1');
			expect(input.selectionStart).toBe(2);
		});

		it('should handle cursor movement around spaces', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+1215');
			// Place cursor just before the space after +1
			input.setSelectionRange(2, 2);
			await fireUserEvent.keyboard('{ArrowRight}');
			expect(input.selectionStart).toBeGreaterThanOrEqual(2);
		});
	});

	describe('Length Capping', () => {
		it('should cap length at maximum valid number length', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '2154567890');
			expect(input.value).toBe('215 456 7890');
			// Try to add extra digits beyond a valid US national number
			await fireUserEvent.type(input, '12345');
			expect(input.value).toBe('215 456 7890');
		});

		it('rejects a digit typed into the middle of a full-length number', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'HU' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+36201234567');
			expect(input.value).toBe('+36 20 123 4567');
			input.setSelectionRange(7, 7);
			await fireUserEvent.keyboard('9');
			expect(input.value).toBe('+36 20 123 4567');
			expect(input.selectionStart).toBe(7);
		});

		it('does not change the bound value when a keystroke is rejected', async () => {
			const onValueChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'HU', onValueChange }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+36201234567');
			const callsBefore = onValueChange.mock.calls.length;
			input.setSelectionRange(7, 7);
			await fireUserEvent.keyboard('9');
			expect(onValueChange.mock.calls.length).toBe(callsBefore);
		});

		it('paste of an over-long number still trims from the end', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			input.focus();
			await fireUserEvent.paste('2154567890123');
			expect(input.value).toBe('215 456 7890');
		});

		it('calls onReject once when a typed digit exceeds the maximum length', async () => {
			const onReject = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'HU', onReject }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+36201234567');
			expect(onReject).not.toHaveBeenCalled();
			await fireUserEvent.keyboard('8');
			expect(onReject).toHaveBeenCalledTimes(1);
			expect(onReject).toHaveBeenCalledWith({
				reason: 'TOO_LONG',
				source: 'key',
				rejected: '8'
			});
			expect(input.value).toBe('+36 20 123 4567');
		});

		it('does not call onReject when a selected digit is replaced', async () => {
			const onReject = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'HU', onReject }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+36201234567');
			// Select the final "7" and type "8" over it: same length, so it's accepted.
			input.setSelectionRange(14, 15);
			await fireUserEvent.keyboard('8');
			expect(onReject).not.toHaveBeenCalled();
			expect(input.value).toBe('+36 20 123 4568');
		});

		it('trims an over-long paste at the end and signals the dropped digits', async () => {
			const onReject = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US', onReject }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			input.focus();
			await fireUserEvent.paste('2154567890123');
			expect(input.value).toBe('215 456 7890');
			expect(onReject).toHaveBeenCalledTimes(1);
			expect(onReject).toHaveBeenCalledWith({
				reason: 'TOO_LONG',
				source: 'paste',
				rejected: '123'
			});
		});
	});

	describe('Paste: length and extensions', () => {
		it('rejects an over-long paste into the middle of a full number', async () => {
			const onReject = vi.fn();
			const onValueChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'HU', onReject, onValueChange }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+36201234567');
			const callsBefore = onValueChange.mock.calls.length;
			input.setSelectionRange(7, 7);
			await fireUserEvent.paste('99');

			expect(input.value).toBe('+36 20 123 4567');
			expect(input.selectionStart).toBe(7);
			expect(onValueChange.mock.calls.length).toBe(callsBefore);
			expect(onReject).toHaveBeenCalledTimes(1);
			expect(onReject).toHaveBeenCalledWith({
				reason: 'TOO_LONG',
				source: 'paste',
				rejected: '99'
			});
		});

		it('trims an over-long international paste into an empty field', async () => {
			const onReject = vi.fn();
			const onValueChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'HU', onReject, onValueChange }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			input.focus();
			await fireUserEvent.paste('+36201234567999');

			expect(input.value).toBe('+36 20 123 4567');
			expect(onValueChange.mock.calls.at(-1)?.[0]).toBe('+36201234567');
			expect(onReject).toHaveBeenCalledTimes(1);
			expect(onReject).toHaveBeenCalledWith({
				reason: 'TOO_LONG',
				source: 'paste',
				rejected: '999'
			});
		});

		it('trims an over-long paste that replaces the whole selection', async () => {
			const onReject = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'HU', onReject }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+36201234567');
			input.setSelectionRange(0, input.value.length);
			await fireUserEvent.paste('+36301112222333');

			expect(input.value).toBe('+36 30 111 2222');
			expect(onReject).toHaveBeenCalledWith({
				reason: 'TOO_LONG',
				source: 'paste',
				rejected: '333'
			});
		});

		it('accepts a mid-number paste that fits without a signal', async () => {
			const onReject = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'HU', onReject }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+362012345');
			input.setSelectionRange(7, 7);
			await fireUserEvent.paste('99');

			expect(input.value).toBe('+36 20 991 2345');
			expect(onReject).not.toHaveBeenCalled();
		});

		it('cuts an extension off a pasted number', async () => {
			const onReject = vi.fn();
			const onValueChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US', onReject, onValueChange }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			input.focus();
			await fireUserEvent.paste('+1 202 555 0123 ext. 45');

			expect(input.value).toBe('+1 202 555 0123');
			expect(onValueChange.mock.calls.at(-1)?.[0]).toBe('+12025550123');
			expect(onReject).toHaveBeenCalledTimes(1);
			expect(onReject).toHaveBeenCalledWith({
				reason: 'EXTENSION',
				source: 'paste',
				rejected: 'ext. 45'
			});
		});

		it('keeps extension digits out of a short number', async () => {
			// Budapest numbers have 8 national digits and HU allows 9, so without the cut
			// the extension digit would merge into the number.
			const onReject = vi.fn();
			const onValueChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'HU', onReject, onValueChange }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			input.focus();
			await fireUserEvent.paste('+36 1 234 5678 x9');

			expect(onValueChange.mock.calls.at(-1)?.[0]).toBe('+3612345678');
			expect(onReject).toHaveBeenCalledWith({
				reason: 'EXTENSION',
				source: 'paste',
				rejected: 'x9'
			});
		});
	});

	describe('Country Matrix Human Flows', () => {
		it.each(countryMatrix)(
			'should support typing and full replacement for $country',
			async ({ country, userTyped, expectedE164, replacementTyped, replacementE164 }) => {
				const mockUpdateValue = vi.fn();
				const mockUpdateValid = vi.fn();

				const { getByTestId } = render(TelInput, {
					props: {
						value: '',
						country,
						options: { validateOn: 'always' },
						onValueChange: mockUpdateValue,
						onValidityChange: mockUpdateValid
					}
				});
				const input = getByTestId('tel-input') as HTMLInputElement;

				await fireUserEvent.type(input, userTyped);
				expect(mockUpdateValue.mock.calls.at(-1)?.[0]).toBe(expectedE164);
				expect(mockUpdateValid.mock.calls.at(-1)?.[0]).toBe(true);
				expect(mockUpdateValue.mock.calls.at(-1)?.[1]).toEqual(
					expect.objectContaining({
						countryCode: country,
						isValid: true,
						e164: expectedE164
					})
				);

				await fireUserEvent.click(input);
				input.setSelectionRange(0, input.value.length);
				await fireUserEvent.paste(replacementTyped);

				expect(mockUpdateValue.mock.calls.at(-1)?.[0]).toBe(replacementE164);
				expect(mockUpdateValid.mock.calls.at(-1)?.[0]).toBe(true);
				expect(mockUpdateValue.mock.calls.at(-1)?.[1]).toEqual(
					expect.objectContaining({
						countryCode: country,
						isValid: true,
						e164: replacementE164
					})
				);
			}
		);

		it.each(countryMatrix)(
			'should support in-place correction edits for $country',
			async ({ country, userTyped, replacementE164 }) => {
				const mockUpdateValue = vi.fn();
				const mockUpdateValid = vi.fn();
				const replacementDigit = replacementE164.slice(-1);

				const { getByTestId } = render(TelInput, {
					props: {
						value: '',
						country,
						options: { validateOn: 'always' },
						onValueChange: mockUpdateValue,
						onValidityChange: mockUpdateValid
					}
				});
				const input = getByTestId('tel-input') as HTMLInputElement;

				await fireUserEvent.type(input, userTyped);
				await fireUserEvent.click(input);
				input.setSelectionRange(input.value.length, input.value.length);
				await fireUserEvent.keyboard(`{Backspace}${replacementDigit}`);

				expect(mockUpdateValid.mock.calls.at(-1)?.[0]).toBe(true);
				expect(mockUpdateValue.mock.calls.at(-1)?.[0]).toBe(replacementE164);
			}
		);
	});

	describe('Input Format Variants', () => {
		it.each(
			countryMatrix.flatMap(({ country, inputVariants }) =>
				inputVariants.map((v) => ({ country, ...v }))
			)
		)(
			'country=$country typed="$typed" → display="$displayedAs" e164=$e164',
			async ({ country, e164, typed, displayedAs }) => {
				const mockUpdateValue = vi.fn();
				const { getByTestId } = render(TelInput, {
					props: {
						value: '',
						country,
						onValueChange: mockUpdateValue
					}
				});
				const input = getByTestId('tel-input') as HTMLInputElement;

				await fireUserEvent.type(input, typed);

				expect(input.value).toBe(displayedAs);
				expect(mockUpdateValue.mock.calls.at(-1)?.[0]).toBe(e164);
			}
		);
	});

	describe('Calling-code leak — repeated leading digits are preserved', () => {
		const leakMatrix = [
			{ country: 'US', typed: '111' },
			{ country: 'CA', typed: '111' },
			{ country: 'RU', typed: '777' },
			{ country: 'KZ', typed: '777' },
			{ country: 'HU', typed: '363' },
			{ country: 'DE', typed: '499' }
		] as const;

		it.each(leakMatrix)(
			'country=$country typing "$typed" keeps every digit',
			async ({ country, typed }) => {
				const { getByTestId } = render(TelInput, {
					props: { value: '', country }
				});
				const input = getByTestId('tel-input') as HTMLInputElement;

				await fireUserEvent.type(input, typed);

				// Display may add formatting spaces, but no digit may be dropped.
				expect(input.value.replace(/\D/g, '')).toBe(typed);
			}
		);

		it('US: prepopulated number → clear → typing 1,1,1 keeps every digit', async () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '+12154567890', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			expect(input.value).toBe('+1 215 456 7890');

			await fireUserEvent.clear(input);
			await fireUserEvent.type(input, '1');
			expect(input.value).toBe('1');
			await fireUserEvent.type(input, '1');
			expect(input.value).toBe('11');
			await fireUserEvent.type(input, '1');
			expect(input.value).toBe('111');
		});
	});

	describe('allowedCountries option', () => {
		it('sets detailedValue.isValid=false and validationError=country_not_allowed when country is not allowed', async () => {
			let detailedValue: Partial<DetailedValue> | null = null;
			let valid: boolean | undefined;
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: null,
					options: { allowedCountries: ['US', 'HU'] },
					onValueChange: (_, dv) => {
						detailedValue = dv;
					},
					onValidityChange: (v) => {
						valid = v;
					}
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			// Type a valid German number
			await fireUserEvent.type(input, '+4930123456789');

			expect(valid).toBe(false);
			expect(detailedValue).toMatchObject({
				isPhoneValid: true,
				isValid: false,
				validationError: 'COUNTRY_NOT_ALLOWED',
				countryCode: 'DE'
			});
		});

		it('does not affect detailedValue.isValid when country is in allowedCountries', async () => {
			let detailedValue: Partial<DetailedValue> | null = null;
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: null,
					options: { allowedCountries: ['US', 'HU'] },
					onValueChange: (_, dv) => {
						detailedValue = dv;
					}
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+12154567890');

			expect(detailedValue).toMatchObject({
				isValid: true,
				validationError: null,
				countryCode: 'US'
			});
		});

		it('treats an empty field as valid even when the preselected country is not allowed', () => {
			const { component } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					required: false,
					options: { allowedCountries: ['GB'] }
				}
			});

			expect(component.api.checkValidity()).toEqual({ valid: true, error: null });
		});

		it('reports REQUIRED (not COUNTRY_NOT_ALLOWED) on an empty required field with a disallowed country', () => {
			const { component } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					required: true,
					options: { allowedCountries: ['GB'] }
				}
			});

			expect(component.api.checkValidity()).toEqual({ valid: false, error: 'REQUIRED' });
		});

		it('still reports COUNTRY_NOT_ALLOWED once a disallowed number is typed', async () => {
			let validationError: ValidationError = null;
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: null,
					options: { allowedCountries: ['GB'] },
					onValueChange: (_, dv) => {
						validationError = dv?.validationError ?? null;
					}
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+12154567890');

			expect(validationError).toBe('COUNTRY_NOT_ALLOWED');
		});

		it('rejects a valid number that belongs to no country (+800), typing and blur agree', async () => {
			const onValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'HU',
					options: { allowedCountries: ['HU'] },
					onValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+80012345678');
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'COUNTRY_NOT_ALLOWED');

			await fireUserEvent.tab();
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'COUNTRY_NOT_ALLOWED');
		});

		it('rejects a half-typed foreign number, typing and blur agree', async () => {
			const onValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'HU',
					options: { allowedCountries: ['HU'], validateOn: 'always' },
					onValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+4479');
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'COUNTRY_NOT_ALLOWED');

			await fireUserEvent.tab();
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'COUNTRY_NOT_ALLOWED');
		});

		it('bind:validity agrees with the shown error for +800', async () => {
			let validity: { valid: boolean; error: ValidationError } | null = null;
			const { getByTestId, component } = render(TelInput, {
				props: {
					value: '',
					country: 'HU',
					options: { allowedCountries: ['HU'] }
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+80012345678');
			await tick();
			validity = component.api.getValidity();
			expect(validity).toEqual({ valid: false, error: 'COUNTRY_NOT_ALLOWED' });
		});
	});

	describe('isPhoneValid in detailedValue', () => {
		it('equals isValid for a valid number with no constraints', async () => {
			let detailedValue: Partial<DetailedValue> | null = null;
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					onValueChange: (_, dv) => {
						detailedValue = dv;
					}
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '2154567890');

			expect(detailedValue).toMatchObject({ isPhoneValid: true, isValid: true });
		});

		it('equals isValid for an invalid (too short) number', async () => {
			let detailedValue: Partial<DetailedValue> | null = null;
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					options: { validateOn: 'input' },
					onValueChange: (_, dv) => {
						detailedValue = dv;
					}
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '215');

			expect(detailedValue).toMatchObject({ isPhoneValid: false, isValid: false });
		});

		it('is true when the phone is valid but the country is not in allowedCountries (isValid false)', async () => {
			let detailedValue: Partial<DetailedValue> | null = null;
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: null,
					options: { allowedCountries: ['US', 'HU'] },
					onValueChange: (_, dv) => {
						detailedValue = dv;
					}
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '+4930123456789');

			expect(detailedValue).toMatchObject({
				isPhoneValid: true,
				isValid: false,
				validationError: 'COUNTRY_NOT_ALLOWED'
			});
		});
	});

	describe('Prop type validation', () => {
		const badPropMsg = (prop: string) => new RegExp(`<TelInput> invalid prop "${prop}"`);

		it('should throw when value is an object', () => {
			expect(() =>
				render(TelInput, {
					props: { validateProps: true, value: {} as unknown as string, country: 'US' }
				})
			).toThrow(badPropMsg('value'));
		});

		it('should throw when value is an array', () => {
			expect(() =>
				render(TelInput, {
					props: { validateProps: true, value: [] as unknown as string, country: 'US' }
				})
			).toThrow(badPropMsg('value'));
		});

		it('should throw when value is a number', () => {
			expect(() =>
				render(TelInput, {
					props: { validateProps: true, value: 123 as unknown as string, country: 'US' }
				})
			).toThrow(badPropMsg('value'));
		});

		it('should throw when country is an object', () => {
			expect(() =>
				render(TelInput, {
					props: { validateProps: true, value: '', country: {} as unknown as null }
				})
			).toThrow(badPropMsg('country'));
		});

		it('should throw when name is an object', () => {
			expect(() =>
				render(TelInput, {
					props: {
						validateProps: true,
						value: '',
						country: 'US',
						name: {} as unknown as string
					}
				})
			).toThrow(badPropMsg('name'));
		});

		it('should throw when placeholder is an array', () => {
			expect(() =>
				render(TelInput, {
					props: {
						validateProps: true,
						value: '',
						country: 'US',
						placeholder: [] as unknown as string
					}
				})
			).toThrow(badPropMsg('placeholder'));
		});

		it('should throw when disabled is a string', () => {
			expect(() =>
				render(TelInput, {
					props: {
						validateProps: true,
						value: '',
						country: 'US',
						disabled: 'yes' as unknown as boolean
					}
				})
			).toThrow(badPropMsg('disabled'));
		});

		it('should throw when readonly is a number', () => {
			expect(() =>
				render(TelInput, {
					props: {
						validateProps: true,
						value: '',
						country: 'US',
						readonly: 1 as unknown as boolean
					}
				})
			).toThrow(badPropMsg('readonly'));
		});

		it('should throw when required is a string', () => {
			expect(() =>
				render(TelInput, {
					props: {
						validateProps: true,
						value: '',
						country: 'US',
						required: 'true' as unknown as boolean
					}
				})
			).toThrow(badPropMsg('required'));
		});

		it('should throw when size is a string', () => {
			expect(() =>
				render(TelInput, {
					props: {
						validateProps: true,
						value: '',
						country: 'US',
						size: '10' as unknown as number
					}
				})
			).toThrow(badPropMsg('size'));
		});

		it('should throw when options is an array', () => {
			expect(() =>
				render(TelInput, {
					props: { validateProps: true, value: '', country: 'US', options: [] as any }
				})
			).toThrow(badPropMsg('options'));
		});

		it('should throw when options is a string', () => {
			expect(() =>
				render(TelInput, {
					props: { validateProps: true, value: '', country: 'US', options: 'blur' as any }
				})
			).toThrow(badPropMsg('options'));
		});

		it('should include the received type in the error message', () => {
			expect(() =>
				render(TelInput, {
					props: { validateProps: true, value: 42 as unknown as string, country: 'US' }
				})
			).toThrow(/received number/);
		});

		it('should include object key hints in the error message when an object is passed', () => {
			expect(() =>
				render(TelInput, {
					props: {
						validateProps: true,
						value: { foo: 1, bar: 2 } as unknown as string,
						country: 'US'
					}
				})
			).toThrow(/object \{ foo, bar \}/);
		});

		it('should not throw for valid props', () => {
			expect(() =>
				render(TelInput, {
					props: {
						validateProps: true,
						value: '',
						country: 'US',
						name: 'phone',
						disabled: false,
						required: true
					}
				})
			).not.toThrow();
		});

		it('should not throw when optional props are null or undefined', () => {
			expect(() =>
				render(TelInput, {
					props: {
						validateProps: true,
						value: '',
						country: null,
						name: null,
						placeholder: null,
						required: null
					}
				})
			).not.toThrow();
		});

		it('should not validate props when validateProps is false (default)', () => {
			expect(() =>
				render(TelInput, { props: { value: 123 as unknown as string, country: 'US' } })
			).not.toThrow(badPropMsg('value'));
		});
	});

	describe('initialFormat prop', () => {
		it('defaults to international format (dial code prefix shown)', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '+36203435150', country: 'HU' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			expect(input.value).toBe('+36 20 343 5150');
		});

		it('displays national format when initialFormat is "national"', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '+36203435150', country: 'HU', initialFormat: 'national' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			expect(input.value).toBe('20 343 5150');
		});

		it('displays international format when initialFormat is "international" (explicit)', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '+36203435150', country: 'HU', initialFormat: 'international' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			expect(input.value).toBe('+36 20 343 5150');
		});

		it('auto-detects country from E164 value in national mode', () => {
			const { getByTestId } = render(TelInput, {
				props: {
					value: '+36203435150',
					initialFormat: 'national'
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			// Country auto-detected as HU, display in national format
			expect(input.value).toBe('20 343 5150');
		});

		it('does not change the E164 value prop when initialFormat is "national"', () => {
			let capturedValue: string | undefined;
			render(TelInput, {
				props: {
					value: '+36203435150',
					country: 'HU',
					initialFormat: 'national',
					onValueChange: (v) => {
						capturedValue = v;
					}
				}
			});
			// onValueChange fires once on mount with the E164 value
			expect(capturedValue).toBe('+36203435150');
		});

		it('strips spaces in national format when spaces option is false', () => {
			const { getByTestId } = render(TelInput, {
				props: {
					value: '+36203435150',
					country: 'HU',
					initialFormat: 'national',
					options: { spaces: false }
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			// "20 343 5150" without spaces → "203435150"
			expect(input.value).toBe('203435150');
			expect(input.value).not.toContain(' ');
		});

		it('user typing continues to work normally after national initial format', async () => {
			const mockValueChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '+36203435150',
					country: 'HU',
					initialFormat: 'national',
					onValueChange: mockValueChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			expect(input.value).toBe('20 343 5150');

			// Clear and retype a different number
			mockValueChange.mockClear();
			await fireUserEvent.clear(input);
			await fireUserEvent.type(input, '301234567');

			expect(mockValueChange.mock.calls.at(-1)?.[0]).toBe('+36301234567');
		});

		it('works with US national format', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '+12154567890', country: 'US', initialFormat: 'national' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			// NANP: component strips parens/hyphens via stripSpecialChars → "215 456 7890"
			expect(input.value).toBe('215 456 7890');
		});

		it('works with GB national format', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '+447947123456', country: 'GB', initialFormat: 'national' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			// GB: "+44 7947 123456" → strip "+44 " → "7947 123456"
			expect(input.value).toBe('7947 123456');
		});

		it('has no effect when value is empty', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'HU', initialFormat: 'national' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			expect(input.value).toBe('');
		});
	});

	describe('placeholderFormat prop', () => {
		// Scenario 1: neither initialFormat nor placeholderFormat provided → international
		it('uses international placeholder by default when neither prop is provided', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			const placeholder = input.getAttribute('placeholder');
			expect(placeholder).toBeTruthy();
			expect(placeholder).toMatch(/^\+/);
		});

		// Scenario 2: only initialFormat='national' → national placeholder
		it('uses national placeholder when only initialFormat="national" is provided', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US', initialFormat: 'national' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			const placeholder = input.getAttribute('placeholder');
			expect(placeholder).toBeTruthy();
			expect(placeholder).not.toMatch(/^\+/);
		});

		// Scenario 2b: only initialFormat='international' → international placeholder
		it('uses international placeholder when only initialFormat="international" is provided', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US', initialFormat: 'international' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			const placeholder = input.getAttribute('placeholder');
			expect(placeholder).toBeTruthy();
			expect(placeholder).toMatch(/^\+/);
		});

		// Scenario 3: only placeholderFormat='national' → national placeholder (initialFormat defaults to international)
		it('uses national placeholder when only placeholderFormat="national" is provided', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US', placeholderFormat: 'national' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			const placeholder = input.getAttribute('placeholder');
			expect(placeholder).toBeTruthy();
			expect(placeholder).not.toMatch(/^\+/);
		});

		// Scenario 3b: only placeholderFormat='international' → international placeholder
		it('uses international placeholder when only placeholderFormat="international" is provided', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US', placeholderFormat: 'international' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			const placeholder = input.getAttribute('placeholder');
			expect(placeholder).toBeTruthy();
			expect(placeholder).toMatch(/^\+/);
		});

		// Scenario 4: both provided, placeholderFormat wins — national over international
		it('placeholderFormat="national" wins over initialFormat="international"', () => {
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					initialFormat: 'international',
					placeholderFormat: 'national'
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			const placeholder = input.getAttribute('placeholder');
			expect(placeholder).toBeTruthy();
			expect(placeholder).not.toMatch(/^\+/);
		});

		// Scenario 4b: both provided, placeholderFormat wins — international over national
		it('placeholderFormat="international" wins over initialFormat="national"', () => {
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					initialFormat: 'national',
					placeholderFormat: 'international'
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			const placeholder = input.getAttribute('placeholder');
			expect(placeholder).toBeTruthy();
			expect(placeholder).toMatch(/^\+/);
		});

		// Verify placeholderFormat does not affect the display value (only the placeholder)
		it('placeholderFormat="national" does not affect the displayed value', () => {
			const { getByTestId } = render(TelInput, {
				props: {
					value: '+12154567890',
					country: 'US',
					placeholderFormat: 'national'
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			// Display value is still international (initialFormat defaults to 'international')
			expect(input.value).toBe('+1 215 456 7890');
			// But placeholder is national
			expect(input.getAttribute('placeholder')).not.toMatch(/^\+/);
		});

		// autoPlaceholder=false → placeholder attribute is null regardless of placeholderFormat
		it('returns null placeholder when autoPlaceholder is false', () => {
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					options: { autoPlaceholder: false },
					placeholderFormat: 'national'
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			expect(input.getAttribute('placeholder')).toBeNull();
		});

		// Works for non-US countries too
		it('produces national placeholder for HU country', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'HU', placeholderFormat: 'national' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			const placeholder = input.getAttribute('placeholder');
			expect(placeholder).toBeTruthy();
			expect(placeholder).not.toMatch(/^\+/);
		});

		it('produces international placeholder for HU country', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'HU', placeholderFormat: 'international' }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			const placeholder = input.getAttribute('placeholder');
			expect(placeholder).toBeTruthy();
			expect(placeholder).toMatch(/^\+36/);
		});

		// spaces=false should produce compact national placeholder
		it('produces compact national placeholder when spaces=false', () => {
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					placeholderFormat: 'national',
					options: { spaces: false }
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			const placeholder = input.getAttribute('placeholder');
			expect(placeholder).toBeTruthy();
			expect(placeholder).not.toMatch(/^\+/);
			expect(placeholder).not.toContain(' ');
		});
	});

	describe('Accessibility attribute passthrough', () => {
		it('should forward aria-label to the input element', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US', 'aria-label': 'Phone number' }
			});
			expect(getByTestId('tel-input').getAttribute('aria-label')).toBe('Phone number');
		});

		it('should forward aria-labelledby to the input element', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US', 'aria-labelledby': 'label-id' }
			});
			expect(getByTestId('tel-input').getAttribute('aria-labelledby')).toBe('label-id');
		});

		it('should forward aria-describedby to the input element', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US', 'aria-describedby': 'hint-id' }
			});
			expect(getByTestId('tel-input').getAttribute('aria-describedby')).toBe('hint-id');
		});

		it('should not set aria-invalid when the input is valid', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '+12154567890', country: 'US', valid: true }
			});
			expect(getByTestId('tel-input').getAttribute('aria-invalid')).toBeNull();
		});

		it('should set aria-invalid="true" when valid is false', async () => {
			const { getByTestId, rerender } = render(TelInput, {
				props: {
					value: '+12154567890',
					country: 'US',
					required: true,
					options: { validateOn: 'always' }
				}
			});
			// Rerender with an invalid value to trigger aria-invalid
			await rerender({ value: 'garbage', required: true });
			expect(getByTestId('tel-input').getAttribute('aria-invalid')).toBe('true');
		});

		it('should allow consumer to override aria-invalid via prop', () => {
			const { getByTestId } = render(TelInput, {
				props: { value: '', country: 'US', 'aria-invalid': true }
			});
			expect(getByTestId('tel-input').getAttribute('aria-invalid')).toBe('true');
		});
	});

	// Plan 018 + research R06: "reward early, punish late" = `validateOn: 'eager'`.
	describe('validateOn: eager timing', () => {
		const renderBlur = (props: Record<string, unknown> = {}) => {
			const onValidityChange = vi.fn();
			const result = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					options: { validateOn: 'eager' },
					onValidityChange,
					...props
				}
			});
			const input = result.getByTestId('tel-input') as HTMLInputElement;
			return { ...result, input, onValidityChange };
		};

		it('does not report on a parent country change before the field is touched', async () => {
			const { rerender, input, onValidityChange } = renderBlur({ required: true });
			await rerender({ country: 'HU' });
			expect(onValidityChange).not.toHaveBeenCalled();
			expect(input.hasAttribute('aria-invalid')).toBe(false);
		});

		it('does not report on a parent value change before the field is touched', async () => {
			const { rerender, input, onValidityChange } = renderBlur();
			await rerender({ value: '+1215' });
			expect(onValidityChange).not.toHaveBeenCalled();
			expect(input.hasAttribute('aria-invalid')).toBe(false);
		});

		it('reports a parent value change once the field is touched', async () => {
			const { rerender, input, onValidityChange } = renderBlur();
			await fireUserEvent.click(input);
			await fireUserEvent.tab();
			await rerender({ value: '+1215' });
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'TOO_SHORT');
		});

		it('does not report an invalid initial value on mount; checkValidity() does', async () => {
			const { component, onValidityChange } = renderBlur({ value: '+1999' });
			expect(onValidityChange).not.toHaveBeenCalled();
			expect(component.api.checkValidity()).toEqual({ valid: false, error: 'TOO_SHORT' });
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'TOO_SHORT');
		});

		it('never reports while typing before the first blur', async () => {
			const { input, onValidityChange } = renderBlur();
			await fireUserEvent.type(input, '2');
			expect(onValidityChange).not.toHaveBeenCalled();
			expect(input.hasAttribute('aria-invalid')).toBe(false);
		});

		it('clears the error live once the number becomes valid (no second blur)', async () => {
			const { input, onValidityChange } = renderBlur();
			await fireUserEvent.type(input, '215');
			expect(onValidityChange).not.toHaveBeenCalled();
			await fireUserEvent.tab();
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'TOO_SHORT');
			expect(input.getAttribute('aria-invalid')).toBe('true');

			await fireUserEvent.click(input);
			await fireUserEvent.keyboard('{End}');
			await fireUserEvent.type(input, '4567890');
			expect(onValidityChange).toHaveBeenLastCalledWith(true, null);
			expect(input.hasAttribute('aria-invalid')).toBe(false);
		});

		it('regression (R06): clear → retype a valid number drops the stale TOO_SHORT', async () => {
			const { input, onValidityChange } = renderBlur({ country: 'HU' });
			await fireUserEvent.type(input, '2');
			await fireUserEvent.tab();
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'TOO_SHORT');

			await fireUserEvent.clear(input);
			// Not required: an empty field is valid, so the error clears right away.
			expect(onValidityChange).toHaveBeenLastCalledWith(true, null);
			expect(input.hasAttribute('aria-invalid')).toBe(false);

			// Retyping goes through invalid partials: no new error while typing...
			onValidityChange.mockClear();
			await fireUserEvent.type(input, '201234567');
			expect(input.value).toBe('20 123 4567');
			// ...and the final valid state is reported.
			expect(onValidityChange.mock.calls.every(([v]) => v === true)).toBe(true);
			expect(input.hasAttribute('aria-invalid')).toBe(false);
		});

		it('touched + required: clearing hides the error; REQUIRED waits for the first submit', async () => {
			const { component, input, onValidityChange } = renderBlur({
				country: 'HU',
				required: true
			});
			await fireUserEvent.type(input, '2');
			await fireUserEvent.tab();
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'TOO_SHORT');

			// Clearing to retype is fixing, not a new mistake.
			await fireUserEvent.clear(input);
			expect(onValidityChange).toHaveBeenLastCalledWith(true, null);
			expect(input.hasAttribute('aria-invalid')).toBe(false);
			await fireUserEvent.tab();
			expect(input.hasAttribute('aria-invalid')).toBe(false);

			// After a submit, an emptied required field is flagged.
			component.api.checkValidity();
			await tick();
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'REQUIRED');
			await fireUserEvent.click(input);
			await fireUserEvent.type(input, '2');
			// The shown error stays, updated, until the number is valid.
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'TOO_SHORT');
			await fireUserEvent.clear(input);
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'REQUIRED');
			await fireUserEvent.tab();
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'REQUIRED');
		});

		it('keeps a shown error while the user fixes it, and clears it on the valid keystroke', async () => {
			const { input, onValidityChange } = renderBlur();
			await fireUserEvent.type(input, '215');
			await fireUserEvent.tab();
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'TOO_SHORT');
			onValidityChange.mockClear();

			await fireUserEvent.click(input);
			await fireUserEvent.keyboard('{End}');
			await fireUserEvent.type(input, '456789');
			// Still unfinished: the error stays (no off/on flicker of aria-invalid).
			expect(onValidityChange).not.toHaveBeenCalled();
			expect(input.getAttribute('aria-invalid')).toBe('true');

			await fireUserEvent.type(input, '0');
			expect(onValidityChange).toHaveBeenLastCalledWith(true, null);
			expect(onValidityChange).toHaveBeenCalledTimes(1);
			expect(input.hasAttribute('aria-invalid')).toBe(false);
		});

		it('touched + required: a parent country change that empties the field drops the error', async () => {
			const { component, input, onValidityChange, rerender } = renderBlur({ required: true });
			await fireUserEvent.type(input, '215');
			await fireUserEvent.tab();
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'TOO_SHORT');

			await rerender({ country: 'HU' });
			expect(onValidityChange).toHaveBeenLastCalledWith(true, null);
			expect(input.hasAttribute('aria-invalid')).toBe(false);

			expect(component.api.checkValidity()).toEqual({ valid: false, error: 'REQUIRED' });
		});

		it('shows an error on the last digit when a full-length number is invalid (no blur)', async () => {
			const { input, onValidityChange, component } = renderBlur();
			await fireUserEvent.type(input, '023456789');
			expect(onValidityChange).not.toHaveBeenCalled();
			// The next digit would be rejected: more typing can't fix this number.
			await fireUserEvent.type(input, '0');
			expect(component.api.getValidity().valid).toBe(false);
			expect(onValidityChange).toHaveBeenCalledTimes(1);
			expect(onValidityChange.mock.calls[0][0]).toBe(false);
			expect(input.getAttribute('aria-invalid')).toBe('true');

			// Deleting a digit to fix it updates the error: still not a valid number.
			await fireUserEvent.keyboard('{Backspace}');
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'TOO_SHORT');
		});

		it('a paste is a finished entry: a wrong pasted number is flagged at once', async () => {
			const { input, onValidityChange } = renderBlur();
			await fireUserEvent.click(input);
			await fireUserEvent.paste('215 456');
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'TOO_SHORT');
			expect(input.getAttribute('aria-invalid')).toBe('true');

			input.setSelectionRange(0, input.value.length);
			await fireUserEvent.paste('215 456 7890');
			expect(onValidityChange).toHaveBeenLastCalledWith(true, null);
			expect(input.hasAttribute('aria-invalid')).toBe(false);
		});

		it('touched + valid → invalid by deleting a digit: no new error until blur', async () => {
			const { input, onValidityChange } = renderBlur();
			await fireUserEvent.type(input, '2154567890');
			await fireUserEvent.tab();
			expect(onValidityChange).toHaveBeenLastCalledWith(true, null);

			onValidityChange.mockClear();
			await fireUserEvent.click(input);
			await fireUserEvent.keyboard('{End}{Backspace}');
			expect(input.value).toBe('215 456 789');
			expect(onValidityChange).not.toHaveBeenCalled();
			expect(input.hasAttribute('aria-invalid')).toBe(false);

			await fireUserEvent.tab();
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'TOO_SHORT');
		});

		it('reset() returns to untouched: reports (true, null), then typing stays silent', async () => {
			const { component, input, onValidityChange } = renderBlur({ required: true });
			await fireUserEvent.type(input, '215');
			await fireUserEvent.tab();
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'TOO_SHORT');

			component.api.reset();
			await Promise.resolve();
			expect(onValidityChange).toHaveBeenLastCalledWith(true, null);
			expect(input.hasAttribute('aria-invalid')).toBe(false);

			onValidityChange.mockClear();
			await fireUserEvent.type(input, '2');
			expect(onValidityChange).not.toHaveBeenCalled();
		});

		it("guard: 'always' still reports a parent country change immediately", async () => {
			const { rerender, onValidityChange } = renderBlur({
				required: true,
				options: { validateOn: 'always' }
			});
			await rerender({ country: 'HU' });
			expect(onValidityChange).toHaveBeenCalledWith(false, 'REQUIRED');
		});

		it('REQUIRED is not raised by blurring an empty field, only by checkValidity()', async () => {
			const { component, input, onValidityChange } = renderBlur({ required: true });
			await fireUserEvent.click(input);
			await fireUserEvent.tab();
			expect(onValidityChange).not.toHaveBeenCalledWith(false, 'REQUIRED');
			expect(input.hasAttribute('aria-invalid')).toBe(false);

			expect(component.api.checkValidity()).toEqual({ valid: false, error: 'REQUIRED' });
			await tick();
			expect(input.getAttribute('aria-invalid')).toBe('true');
		});
	});

	describe('validateOn: other timings', () => {
		const renderWith = (
			validateOn: unknown,
			props: Record<string, unknown> = {}
		): ReturnType<typeof render<typeof TelInput>> & {
			input: HTMLInputElement;
			onValidityChange: ReturnType<typeof vi.fn>;
		} => {
			const onValidityChange = vi.fn();
			const result = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					options: { validateOn },
					onValidityChange,
					...props
				}
			} as never);
			const input = result.getByTestId('tel-input') as HTMLInputElement;
			return { ...result, input, onValidityChange };
		};

		it("'blur': a shown error stays while typing a fix and clears on the next blur", async () => {
			const { input, onValidityChange } = renderWith('blur');
			await fireUserEvent.type(input, '215');
			await fireUserEvent.tab();
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'TOO_SHORT');

			onValidityChange.mockClear();
			await fireUserEvent.click(input);
			await fireUserEvent.keyboard('{End}');
			await fireUserEvent.type(input, '4567890');
			expect(onValidityChange).not.toHaveBeenCalled();
			expect(input.getAttribute('aria-invalid')).toBe('true');

			await fireUserEvent.tab();
			expect(onValidityChange).toHaveBeenLastCalledWith(true, null);
			expect(input.hasAttribute('aria-invalid')).toBe(false);
		});

		it("'blur': a parent country change before touch is silent", async () => {
			const { rerender, onValidityChange } = renderWith('blur', { required: true });
			await rerender({ country: 'HU' });
			expect(onValidityChange).not.toHaveBeenCalled();
		});

		it("'submit': blur shows nothing, checkValidity() raises, typing a fix clears", async () => {
			const { component, input, onValidityChange } = renderWith('submit');
			await fireUserEvent.type(input, '215');
			await fireUserEvent.tab();
			expect(onValidityChange).not.toHaveBeenCalledWith(false, 'TOO_SHORT');
			expect(input.hasAttribute('aria-invalid')).toBe(false);

			expect(component.api.checkValidity()).toEqual({ valid: false, error: 'TOO_SHORT' });
			await tick();
			expect(input.getAttribute('aria-invalid')).toBe('true');

			await fireUserEvent.click(input);
			await fireUserEvent.keyboard('{End}');
			await fireUserEvent.type(input, '4567890');
			expect(onValidityChange).toHaveBeenLastCalledWith(true, null);
			expect(input.hasAttribute('aria-invalid')).toBe(false);
		});

		it("'submit': after the first submit, errors appear on blur", async () => {
			const { component, input, onValidityChange } = renderWith('submit');
			await fireUserEvent.type(input, '215');
			component.api.checkValidity();
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'TOO_SHORT');

			await fireUserEvent.click(input);
			await fireUserEvent.keyboard('{End}');
			await fireUserEvent.type(input, '4567890');
			expect(onValidityChange).toHaveBeenLastCalledWith(true, null);
			// Breaking a valid number raises nothing while typing...
			await fireUserEvent.keyboard('{Backspace}');
			expect(onValidityChange).toHaveBeenLastCalledWith(true, null);
			// ...but blur does, now that the form was submitted.
			await fireUserEvent.tab();
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'TOO_SHORT');

			// reset() forgets the submit.
			component.api.reset();
			await fireUserEvent.type(input, '215');
			await fireUserEvent.tab();
			expect(onValidityChange).toHaveBeenLastCalledWith(true, null);
		});

		it("{ raise: 'input', clear: 'blur' }: raises while typing, clears only on blur", async () => {
			const { input, onValidityChange } = renderWith({ raise: 'input', clear: 'blur' });
			await fireUserEvent.type(input, '2');
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'TOO_SHORT');

			await fireUserEvent.type(input, '154567890');
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'TOO_SHORT');

			await fireUserEvent.tab();
			expect(onValidityChange).toHaveBeenLastCalledWith(true, null);
		});
	});

	describe('validity reporting: dedupe, live truth, external errors, native forms', () => {
		it('onValidityChange fires only when (valid, error) changes; check and reset always fire', async () => {
			const onValidityChange = vi.fn();
			const { getByTestId, component } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					options: { validateOn: 'always' },
					onValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			await fireUserEvent.type(input, '215');
			expect(onValidityChange.mock.calls).toEqual([[false, 'TOO_SHORT']]);

			await fireUserEvent.type(input, '4567890');
			expect(onValidityChange.mock.calls).toEqual([
				[false, 'TOO_SHORT'],
				[true, null]
			]);

			component.api.checkValidity();
			expect(onValidityChange).toHaveBeenCalledTimes(3);

			component.api.reset();
			component.api.reset();
			expect(onValidityChange).toHaveBeenCalledTimes(5);
		});

		it('re-validates when allowedCountries changes by content (plan 011)', async () => {
			const onValidityChange = vi.fn();
			const { rerender } = render(TelInput, {
				props: {
					value: '+36201234567',
					country: 'HU',
					options: { validateOn: 'always', allowedCountries: ['US', 'HU'] },
					onValidityChange
				}
			});
			onValidityChange.mockClear();

			await rerender({ options: { validateOn: 'always', allowedCountries: ['US', 'HU'] } });
			expect(onValidityChange).not.toHaveBeenCalled();

			await rerender({ options: { validateOn: 'always', allowedCountries: ['US'] } });
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'COUNTRY_NOT_ALLOWED');

			await rerender({ options: { validateOn: 'always', allowedCountries: ['US', 'HU'] } });
			expect(onValidityChange).toHaveBeenLastCalledWith(true, null);
		});

		it('re-validates an empty field when required changes', async () => {
			const onValidityChange = vi.fn();
			const { rerender } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					options: { validateOn: 'always' },
					onValidityChange
				}
			});
			await rerender({ required: true });
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'REQUIRED');
			await rerender({ required: false });
			expect(onValidityChange).toHaveBeenLastCalledWith(true, null);
		});

		it('api.getValidity() returns the live result without reporting or touching', async () => {
			const onValidityChange = vi.fn();
			const { getByTestId, component } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					required: true,
					options: { validateOn: 'eager' },
					onValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;

			expect(component.api.getValidity()).toEqual({ valid: false, error: 'REQUIRED' });
			await fireUserEvent.type(input, '215');
			expect(component.api.getValidity()).toEqual({ valid: false, error: 'TOO_SHORT' });
			// Still untouched: nothing reported, typing stays silent.
			expect(onValidityChange).not.toHaveBeenCalled();
			expect(input.hasAttribute('aria-invalid')).toBe(false);
		});

		it("'eager' raises an error typing can't fix while typing, even untouched", async () => {
			const onValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'HU',
					options: { validateOn: 'eager', allowedCountries: ['HU'] },
					onValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			await fireUserEvent.type(input, '+1215');
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'COUNTRY_NOT_ALLOWED');
			expect(input.getAttribute('aria-invalid')).toBe('true');
		});

		it("'blur' does not raise COUNTRY_NOT_ALLOWED while typing", async () => {
			const onValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'HU',
					options: { validateOn: 'blur', allowedCountries: ['HU'] },
					onValidityChange
				}
			});
			await fireUserEvent.type(getByTestId('tel-input'), '+1215');
			expect(onValidityChange).not.toHaveBeenCalled();
		});

		it('customError marks the field invalid and clears on the next edit', async () => {
			const onValidityChange = vi.fn();
			const { getByTestId, rerender, component } = render(TelInput, {
				props: {
					value: '+12154567890',
					country: 'US',
					customError: 'Already registered',
					onValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			await tick();
			expect(input.getAttribute('aria-invalid')).toBe('true');
			expect(onValidityChange).toHaveBeenLastCalledWith(false, null);
			expect(component.api.getValidity()).toEqual({ valid: false, error: null });

			await fireUserEvent.click(input);
			await fireUserEvent.keyboard('{End}{Backspace}');
			await fireUserEvent.type(input, '1');
			expect(input.hasAttribute('aria-invalid')).toBe(false);
			expect(onValidityChange).toHaveBeenLastCalledWith(true, null);

			await rerender({ customError: 'Taken' });
			expect(input.getAttribute('aria-invalid')).toBe('true');
			expect(onValidityChange).toHaveBeenLastCalledWith(false, null);
		});

		it('the native invalid event counts as a check (empty required field)', async () => {
			const onValidityChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					required: true,
					options: { validateOn: 'eager' },
					onValidityChange
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			expect(input.checkValidity()).toBe(false); // native required → fires `invalid`
			expect(onValidityChange).toHaveBeenLastCalledWith(false, 'REQUIRED');
		});

		it('nativeValidation mirrors the live result into the custom validity', async () => {
			const { getByTestId } = render(TelInput, {
				props: {
					value: '',
					country: 'US',
					required: true,
					options: {
						validateOn: 'eager',
						nativeValidation: (error: string) => `Phone: ${error}`
					}
				}
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			await tick();
			// REQUIRED is left to the native `required` attribute.
			expect(input.validity.customError).toBe(false);
			expect(input.validity.valueMissing).toBe(true);

			await fireUserEvent.type(input, '215');
			expect(input.validationMessage).toBe('Phone: TOO_SHORT');

			await fireUserEvent.type(input, '4567890');
			expect(input.validity.valid).toBe(true);
		});

		it('without nativeValidation the custom validity is left alone', async () => {
			const { getByTestId } = render(TelInput, { props: { value: '', country: 'US' } });
			const input = getByTestId('tel-input') as HTMLInputElement;
			await fireUserEvent.type(input, '215');
			expect(input.validity.customError).toBe(false);
		});

		it('a native form reset resets the field', async () => {
			const form = document.createElement('form');
			document.body.appendChild(form);
			const onValueChange = vi.fn();
			const { getByTestId } = render(TelInput, {
				target: form,
				props: { value: '', country: 'US', onValueChange }
			});
			const input = getByTestId('tel-input') as HTMLInputElement;
			await fireUserEvent.type(input, '2154567890');
			form.reset();
			await new Promise((r) => setTimeout(r));
			expect(input.value).toBe('');
			expect(onValueChange).toHaveBeenLastCalledWith('', null);
			form.remove();
		});
	});
});
