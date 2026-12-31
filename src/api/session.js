import { removeToken } from '../utils/helpers';
import { ROUTES } from '../utils/constants';
import { hasTypedText } from '../utils/typedForms';

/* The end of a session: straight to the sign-in page, unless typed text would be lost. */
let listener = null;
let ended = false;

export const onSessionEnded = (fn) => { listener = fn; return () => { if (listener === fn) listener = null; }; };
export const resumeSession = () => { ended = false; };

export const endSession = () => {
  if (ended) return;
  removeToken();
  if (listener && hasTypedText()) { ended = true; listener(); return; }
  window.location.href = ROUTES.LOGIN;
};
