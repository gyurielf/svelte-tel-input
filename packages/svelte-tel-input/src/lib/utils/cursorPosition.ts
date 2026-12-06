interface CalculateCursorPositionProps {
	beforeValue: string;
	beforeCursor: number;
	afterInputValue?: string;
	afterInputCursor?: number;
	afterValue: string;
	currentCursor?: number;
	isDeletion: boolean;
	deletionDirection: 'forward' | 'backward' | null;
	hasSelection: boolean;
}

/**
 * Check if a character is a digit
 */
export const isDigit = (char?: string): boolean => {
	if (!char) return false;
	return /^\d$/.test(char);
};

const isRelevantChar = (char?: string): boolean => {
	if (!char) return false;
	return char === '+' || isDigit(char);
};

/**
 * Count digits up to a position in a string
 */
const countRelevantUpTo = (str: string, position: number): number => {
	let count = 0;
	for (let i = 0; i < position && i < str.length; i++) {
		if (isRelevantChar(str[i])) {
			count++;
		}
	}
	return count;
};

/**
 * Find position of nth digit in a string
 */
const findNthRelevantPosition = (str: string, n: number, afterPosition = false): number => {
	let count = 0;
	for (let i = 0; i < str.length; i++) {
		if (isRelevantChar(str[i])) {
			count++;
			if (count === n) {
				return afterPosition ? i + 1 : i;
			}
		}
	}
	return str.length;
};

const skipFormattingChars = (str: string, pos: number): number => {
	let p = pos;
	while (p < str.length && str[p] && !isRelevantChar(str[p])) {
		p++;
	}
	return p;
};

/**
 * Calculate the correct cursor position after input formatting
 */
export const calculateCursorPosition = ({
	beforeValue,
	beforeCursor,
	afterInputValue,
	afterInputCursor,
	afterValue,
	currentCursor,
	isDeletion,
	deletionDirection,
	hasSelection
}: CalculateCursorPositionProps): number => {
	// Handle empty cases
	if (!afterValue) return 0;
	if (!beforeValue) return afterValue.length;

	// Place the caret after the nth relevant char of the formatted value (0 → start).
	const placeAfter = (n: number): number =>
		n <= 0
			? 0
			: Math.min(
					skipFormattingChars(afterValue, findNthRelevantPosition(afterValue, n, true)),
					afterValue.length
				);

	// Main path, for every edit type: count the relevant chars before the browser's own
	// caret in the raw edited value and put the caret after as many in the formatted one.
	if (afterInputValue !== undefined && afterInputCursor !== undefined) {
		return placeAfter(countRelevantUpTo(afterInputValue, afterInputCursor));
	}

	// Legacy path, for callers without the raw edited value and caret.
	// Count relevant chars (+ and digits) before cursor in the original value
	const digitsBefore = countRelevantUpTo(beforeValue, beforeCursor);

	// Handle deletion
	if (isDeletion) {
		if (hasSelection) {
			// Selection was deleted - position after the remaining digits before selection
			return placeAfter(countRelevantUpTo(beforeValue, beforeCursor));
		}

		if (deletionDirection === 'backward') {
			// Backspace - we deleted one digit, so position after the previous digit
			// If we had 3 digits before cursor, now we should have 2, position after digit 2
			return placeAfter(digitsBefore - 1);
		} else {
			// Forward delete - position stays at the same digit count
			// If we had 3 digits before cursor, position after digit 3
			return placeAfter(digitsBefore);
		}
	}

	// Handle insertion/replacement
	// Find where we are in terms of relevant chars (+ and digits) in the *unformatted* value
	// as it exists right after the browser applied the edit.
	// (Using a cursor index from one string against another is a common source of caret drift.)
	const digitsAfter = countRelevantUpTo(
		afterInputValue ?? afterValue,
		afterInputCursor ?? currentCursor ?? 0
	);

	// If we added digits, position after the last one added
	if (digitsAfter > digitsBefore) return placeAfter(digitsAfter);

	// Default: try to maintain relative position
	return placeAfter(digitsBefore);
};
