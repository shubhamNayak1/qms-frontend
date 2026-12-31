import React, { useCallback, useEffect, useRef, useState } from 'react';
import ESignDialog from './ESignDialog';
import SessionEnded from './SessionEnded';
import { watchTypedForms } from '../utils/typedForms';

/**
 * Global e-signature prompt (21 CFR Part 11 §11.200).
 *
 * Every QMS workflow action — submit, approve / forward, send back,
 * reject, close, cancel, reopen — is a signed act. The API helpers in
 * src/api/qmsApi.js call `requestESignature()` whenever the caller has
 * not already collected a signature, so every stage panel in every
 * module is covered without each one wiring its own dialog.
 *
 * requestESignature({ meaning, recordRef, actionLabel })
 *   → Promise<string>  resolves with the password once the server has
 *                      verified it; rejects with an axios-shaped error
 *                      if the user cancels.
 */

let opener = null;

export const SIGNATURE_CANCELLED = 'Electronic signature cancelled. Nothing was changed.';

export const requestESignature = (cfg = {}) => {
  if (!opener) {
    return Promise.reject(Object.assign(new Error('E-signature prompt is not available'), {
      response: { data: { message: 'E-signature prompt is not available. Reload the page and try again.' } },
    }));
  }
  return opener(cfg);
};

const ESignProvider = ({ children }) => {
  const [pending, setPending] = useState(null); // { cfg, resolve, reject }
  const pendingRef = useRef(null);
  pendingRef.current = pending;

  const open = useCallback((cfg) => new Promise((resolve, reject) => {
    // A second request while one is open cancels the first.
    if (pendingRef.current) pendingRef.current.reject(cancelError());
    setPending({ cfg, resolve, reject });
  }), []);

  useEffect(() => {
    opener = open;
    return () => { if (opener === open) opener = null; };
  }, [open]);

  useEffect(watchTypedForms, []);

  const handleClose = () => {
    if (pending) pending.reject(cancelError());
    setPending(null);
  };

  const handleSigned = async (password) => {
    if (!pending) return;
    pending.resolve(password);
    setPending(null);
  };

  return (
    <>
      {children}
      <SessionEnded />
      <ESignDialog
        open={!!pending}
        onClose={handleClose}
        onSigned={handleSigned}
        meaning={pending?.cfg?.meaning}
        recordRef={pending?.cfg?.recordRef}
        actionLabel={pending?.cfg?.actionLabel || 'Sign & continue'}
        defaultReason={pending?.cfg?.defaultReason}
      />
    </>
  );
};

function cancelError() {
  return Object.assign(new Error(SIGNATURE_CANCELLED), {
    signatureCancelled: true,
    response: { data: { message: SIGNATURE_CANCELLED } },
  });
}

export default ESignProvider;
