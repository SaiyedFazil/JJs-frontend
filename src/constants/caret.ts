/**
 * The ember caret, selection and selection handles that every text input
 * shares, as Uniwind colour props: spread it onto a TextInput.
 *
 * Uniwind reads a `*ColorClassName` prop through the `accent-` prefix only.
 * `text-ember` there resolves to no colour, and the phone's defaults show.
 *
 * Android paints `selectionColor` exactly as given, behind the selected text,
 * so the highlight is ember at 30% — translucent like the platform's own — and
 * the text stays readable. The caret and the drag handles are solid ember.
 * iOS has no handle prop and ignores it.
 */
export const EMBER_CARET = {
  cursorColorClassName: 'accent-ember',
  selectionColorClassName: 'accent-ember/30',
  selectionHandleColorClassName: 'accent-ember',
} as const;
