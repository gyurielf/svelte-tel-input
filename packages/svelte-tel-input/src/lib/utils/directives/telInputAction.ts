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
			node.onkeydown = null;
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
	el.onbeforeinput = (e: InputEvent) => {
		inputState = {
			beforeValue: el.value,
			beforeCursor: el.selectionStart ?? 0,
			beforeSelection: (el.selectionEnd ?? 0) - (el.selectionStart ?? 0)
		};

		// Handle formatting-char deletion - skip over spaces, hyphens, parentheses, etc.
		const isBackspace = e.inputType === 'deleteContentBackward';
		const isDelete = e.inputType === 'deleteContentForward';

		if (isBackspace && inputState.beforeSelection === 0) {
			const charBefore = el.value[inputState.beforeCursor - 1];
			if (isFormattingChar(charBefore)) {
				e.preventDefault();
				const newPos = inputState.beforeCursor - 1;
				el.setSelectionRange(newPos, newPos);
			}
		}

		if (isDelete && inputState.beforeSelection === 0) {
			const charAfter = el.value[inputState.beforeCursor];
			if (isFormattingChar(charAfter)) {
				e.preventDefault();
				const newPos = inputState.beforeCursor + 1;
				el.setSelectionRange(newPos, newPos);
			}
		}
	};

	/**
	 * Handle input changes and cursor positioning
	 */
	el.oninput = (e: Event) => {
		onInput(e as InputEvent, params, el);
	};

	/**
	 * Handle special keys
	 */
	el.onkeydown = (e: KeyboardEvent) => {
		onKeyDown(e, el);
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
const BULK_SOURCES: Record<string, RejectDetail['source']> = {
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
	node.setSelectionRange(newPosition, newPosition);

	// Notify parent component, passing the already-computed parse so the
	// component can reuse it instead of re-parsing the same input.
	params.handler(formattedInput, { detail: details, countryIso2: params.country ?? null });

	// Clear state
	inputState = null;

	// Part of a paste, drop or autofill was dropped: signal it once the kept part is in.
	for (const detail of partialRejects) params.onReject?.(detail);
};

/**
 * Handle special keyboard events
 */
const onKeyDown = (e: KeyboardEvent, el: HTMLInputElement) => {
	if (!e.key) return;

	const isBackspace = e.code === 'Backspace' || e.key === 'Backspace';
	const isDelete = e.code === 'Delete' || e.key === 'Delete';

	if (!isBackspace && !isDelete) return;

	const cursor = el.selectionStart ?? 0;
	const hasSelection = (el.selectionEnd ?? 0) - cursor > 0;

	// Don't interfere if there's a selection
	if (hasSelection) return;

	// Skip over formatting characters on backspace/delete (spaces, hyphens, parentheses, etc).
	if (isBackspace && cursor > 0) {
		const charBefore = el.value[cursor - 1];
		if (isFormattingChar(charBefore)) {
			e.preventDefault();
			let newPos = cursor - 1;
			while (newPos > 0 && isFormattingChar(el.value[newPos - 1])) {
				newPos--;
			}
			el.setSelectionRange(newPos, newPos);
		}
		return;
	}

	if (isDelete && cursor < el.value.length) {
		const charAfter = el.value[cursor];
		if (isFormattingChar(charAfter)) {
			e.preventDefault();
			let newPos = cursor + 1;
			while (newPos < el.value.length && isFormattingChar(el.value[newPos])) {
				newPos++;
			}
			el.setSelectionRange(newPos, newPos);
		}
	}
};
