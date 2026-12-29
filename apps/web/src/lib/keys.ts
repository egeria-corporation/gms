// SPDX-License-Identifier: AGPL-3.0-only
// Enter that should run an action. An IME uses Enter to confirm a character, and that key must not
// also submit, add a link, or open a result.

type EnterEvent = {
  key: string;
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  repeat: boolean;
  preventDefault: () => void;
  nativeEvent: { isComposing: boolean; keyCode: number };
};

/** True when this Enter should run the control's action. Composition, modifiers, and key repeat do not. */
export function actOnEnter(e: EnterEvent): boolean {
  if (e.key !== "Enter" || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return false;
  e.preventDefault();
  if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229 || e.repeat) return false;
  return true;
}
