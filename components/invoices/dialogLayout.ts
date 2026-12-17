/**
 * Button rows in the invoice dialogs. On phones the `Modal` is a bottom
 * sheet: the buttons stack full width at 52px, main action on top. From `sm`
 * up (a centred dialog) they sit right-aligned in a row, main action last.
 * Put Cancel first in the DOM and the main action last. Add the top margin
 * where it is used.
 */
export const DIALOG_ACTIONS =
  "flex flex-col-reverse gap-3 sm:flex-row sm:justify-end sm:gap-2";

/** Phone sizing for each button in a `DIALOG_ACTIONS` row. */
export const DIALOG_BUTTON = "max-sm:h-[52px] max-sm:w-full max-sm:text-[16px]";
