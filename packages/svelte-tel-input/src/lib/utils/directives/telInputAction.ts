import type { CountryCode, PreParsed, RejectDetail } from '#lib/types/index.js';
import { getCountryByIso2 } from '#lib/utils/countryHelpers.js';
import {
	parsePhoneInput,
	normalizeForLibphonenumber,
	isTooLong,
	capToMaxValidLength,
	splitExtension
} from '#lib/utils/helpers.js';
import { calculateCursorPosition } from '../cursorPosition.js';

interface TelInputActionParams {
	handler: (val: string, preParsed?: PreParsed) => void;
	onReject?: (detail: RejectDetail) => void;
	spaces: boolean;
	country: CountryCode | null | undefined;
	value: string;
}

interface InputState {
	beforeValue: string;
	beforeCursor: number;
	beforeSelection: number;
}

let inputState: InputState | null = null;

const isFormattingChar = (ch?: string): boolean => {
	if (!ch) return false;
	return !/[0-9+]/.test(ch);
};

const relevantCount = (s: string): number => (s.match(/[0-9+]/g) ?? []).length;

export const telInputAction = (node: HTMLInputElement, params: TelInputActionParams) => {
	registerListeners(node, params);
	return {
		update(params: TelInputActionParams) {
			registerListeners(node, params);
			if (params.value === null || params.value === '') {
				node.value = '';
			}
		},
		destroy() {
			node.onbeforeinput = null;
			node.oninput = null;
			inputState = null;
		}
	};
};

const registerListeners = (el: HTMLInputElement, params: TelInputActionParams) => {
	/**
	 * Capture state before input changes
	 */
	el.onbeforeinput = () => {
		inputState = {
			beforeValue: el.value,
			beforeCursor: el.selectionStart ?? 0,
			beforeSelection: (el.selectionEnd ?? 0) - (el.selectionStart ?? 0)
		};
	};

	/**
	 * Handle input changes and cursor positioning
	 */
	el.oninput = (e: Event) => {
		onInput(e as InputEvent, params, el);
	};
};

/**
 * Determine if this is a deletion operation
 */
const isDeletion = (inputType?: string): boolean => {
	return inputType?.toLowerCase().includes('delete') ?? false;
};

/**
 * Determine deletion direction
 */
const getDeletionDirection = (inputType?: string): 'forward' | 'backward' | null => {
	if (!isDeletion(inputType)) return null;
	return inputType?.toLowerCase().includes('forward') ? 'forward' : 'backward';
};

/**
 * Bulk insertions: the user's intent is "put this number in", so they get their own
 * length and extension handling. Autofill is assumed to arrive as
 * `insertReplacementText`; what each browser emits is unverified.
 */
const BULK_SOURCES: Record<string, NonNullable<PreParsed['source']>> = {
	insertFromPaste: 'paste',
	insertFromDrop: 'drop',
	insertReplacementText: 'autofill'
};

/**
 * Split the edited value into the untouched text before and after the edit and the
 * inserted text, using the value and selection captured in `beforeinput`. Without a
 * usable before-state the whole value counts as inserted into an empty field.
 */
const splitEdit = (state: InputState | null, after: string) => {
	if (state) {
		const prefix = state.beforeValue.slice(0, state.beforeCursor);
		const suffix = state.beforeValue.slice(state.beforeCursor + state.beforeSelection);
		if (
			after.length >= prefix.length + suffix.length &&
			after.startsWith(prefix) &&
			after.endsWith(suffix)
		) {
			return {
				prefix,
				inserted: after.slice(prefix.length, after.length - suffix.length),
				suffix
			};
		}
	}
	return { prefix: '', inserted: after, suffix: '' };
};

/**
 * Main input handler
 */
const onInput = (event: InputEvent, params: TelInputActionParams, node: HTMLInputElement) => {
	if (!node?.contains(event.target as HTMLInputElement)) return;

	const state = inputState || {
		beforeValue: '',
		beforeCursor: 0,
		beforeSelection: 0
	};

	const userInput = node.value;
	const currentCursor = node.selectionStart ?? 0;

	const normalized = normalizeForLibphonenumber(userInput);
	const countryObj = params.country ? getCountryByIso2(params.country) : undefined;

	// A typed character that would make the number too long is rejected, as with
	// native `maxlength`: restore the previous value and caret, and skip the handler
	// because the value did not change. Paste, drop and autofill have their own branch
	// below. Keep both checks before any cursor maths.
	if (event.inputType === 'insertText' && inputState && isTooLong(normalized, countryObj?.iso2)) {
		node.value = state.beforeValue;
		node.setSelectionRange(state.beforeCursor, state.beforeCursor + state.beforeSelection);
		inputState = null;
		params.onReject?.({ reason: 'TOO_LONG', source: 'key', rejected: event.data ?? '' });
		return;
	}

	let afterInput = userInput;
	let afterCursor = currentCursor;
	let normalizedInput = normalized;

	// A deletion that removed only formatting (e.g. a non-cancelable Backspace over a
	// space on mobile keyboards) also removes the adjacent digit, so the edit isn't a no-op.
	if (
		isDeletion(event.inputType) &&
		state.beforeSelection === 0 &&
		relevantCount(afterInput) === relevantCount(state.beforeValue)
	) {
		if (getDeletionDirection(event.inputType) === 'backward') {
			let i = afterCursor - 1;
			while (i >= 0 && isFormattingChar(afterInput[i])) i--;
			if (i >= 0) {
				afterInput = afterInput.slice(0, i) + afterInput.slice(i + 1);
				afterCursor = i;
			}
		} else {
			let i = afterCursor;
			while (i < afterInput.length && isFormattingChar(afterInput[i])) i++;
			if (i < afterInput.length)
				afterInput = afterInput.slice(0, i) + afterInput.slice(i + 1);
		}
		normalizedInput = normalizeForLibphonenumber(afterInput);
	}
	const partialRejects: RejectDetail[] = [];

	// Paste, drop and autofill. An extension (`ext. 45`, `x45`, `#45`, `;ext=45`) is
	// cut at its marker before parsing, so its digits never merge into the number. If
	// the result is too long, a mid-number insertion is rejected as a whole (trimming
	// the end would store a different number than the one on screen), while an
	// insertion at the end is trimmed from the end. Both are signalled with `onReject`.
	const bulkSource = event.inputType ? BULK_SOURCES[event.inputType] : undefined;
	if (bulkSource) {
		const { prefix, inserted, suffix } = splitEdit(inputState, userInput);
		const { number, extension } = splitExtension(inserted);
		if (extension !== null) {
			afterInput = prefix + number + suffix;
			afterCursor = prefix.length + number.length;
			normalizedInput = normalizeForLibphonenumber(afterInput);
		}

		const lengthCountry = normalizedInput.startsWith('+') ? undefined : countryObj?.iso2;
		const tooLong = isTooLong(normalizedInput, countryObj?.iso2);
		if (tooLong && /\d/.test(suffix)) {
			node.value = state.beforeValue;
			node.setSelectionRange(state.beforeCursor, state.beforeCursor + state.beforeSelection);
			inputState = null;
			params.onReject?.({ reason: 'TOO_LONG', source: bulkSource, rejected: inserted });
			return;
		}

		if (extension !== null) {
			partialRejects.push({ reason: 'EXTENSION', source: bulkSource, rejected: extension });
		}
		if (tooLong) {
			const kept = capToMaxValidLength(normalizedInput, lengthCountry);
			partialRejects.push({
				reason: 'TOO_LONG',
				source: bulkSource,
				rejected: normalizedInput.slice(kept.length)
			});
		}
	}

	const details = parsePhoneInput(normalizedInput, countryObj);

	// Display formatting:
	// - When `spaces` is true, show formatted-as-you-type output (national or intl)
	// - When `spaces` is false, show unformatted normalized input (keeps optional leading '+')
	const formattedInput = params.spaces
		? (details.formattedNumber ?? normalizedInput)
		: normalizedInput;

	// Calculate new cursor position
	const deletionDir = getDeletionDirection(event.inputType);
	const hasSelection = state.beforeSelection > 0;

	const newPosition = calculateCursorPosition({
		beforeValue: state.beforeValue,
		beforeCursor: state.beforeCursor,
		afterInputValue: afterInput,
		afterInputCursor: afterCursor,
		afterValue: formattedInput,
		isDeletion: isDeletion(event.inputType),
		deletionDirection: deletionDir,
		hasSelection
	});

	// Update value and cursor
	node.value = formattedInput;
	if (node.selectionStart !== newPosition || node.selectionEnd !== newPosition) {
		node.setSelectionRange(newPosition, newPosition);
	}

	// Notify parent component, passing the already-computed parse so the
	// component can reuse it instead of re-parsing the same input.
	params.handler(formattedInput, {
		detail: details,
		countryIso2: params.country ?? null,
		source: bulkSource
	});

	// Clear state
	inputState = null;

	// Part of a paste, drop or autofill was dropped: signal it once the kept part is in.
	for (const detail of partialRejects) params.onReject?.(detail);
};
