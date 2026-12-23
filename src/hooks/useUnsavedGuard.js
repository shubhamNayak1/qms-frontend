import { useContext, useEffect } from 'react';
import { UNSAFE_NavigationContext as NavigationContext } from 'react-router-dom';

/**
 * While `dirty`, ask before leaving: by an in-app link or menu, or by
 * reloading or closing the tab. BrowserRouter has no blocker of its own, so
 * the router's push/replace are wrapped. The browser Back button is not covered.
 */
const useUnsavedGuard = (dirty, message) => {
  const { navigator } = useContext(NavigationContext);
  useEffect(() => {
    if (!dirty) return undefined;
    const { push, replace } = navigator;
    const ask = (go) => (...args) => {
      // eslint-disable-next-line no-alert
      if (window.confirm(message)) go.apply(navigator, args);
    };
    navigator.push = ask(push);
    navigator.replace = ask(replace);
    const onUnload = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onUnload);
    return () => {
      navigator.push = push; navigator.replace = replace;
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [dirty, message, navigator]);
};

export default useUnsavedGuard;
