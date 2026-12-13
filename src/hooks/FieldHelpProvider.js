import React, { createContext, useContext, useMemo } from 'react';
import useFieldHelp from './useFieldHelp';

/**
 * Phase 4 Stage 9F — Scope a module's help-text map over a form tree.
 *
 * Wrap a dialog:
 *   <FieldHelpProvider module="CAPA">
 *     <CreateForm />
 *   </FieldHelpProvider>
 *
 * Then any descendant can resolve a help string by field key:
 *   const { get } = useFieldHelpContext();
 *   <TextField helperText={get('title')} ... />
 *
 * COMMON acts as the fallback module — if the specific module doesn't
 * register a key, the COMMON row wins. That keeps the
 * title / priority / description help in one place without having to
 * duplicate it per module.
 */

const Ctx = createContext({ get: () => undefined });

export const FieldHelpProvider = ({ module, children }) => {
  const specific = useFieldHelp(module);
  const common   = useFieldHelp('COMMON');
  const value = useMemo(() => ({
    get: (key) => specific.get(key) ?? common.get(key),
  }), [specific, common]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export const useFieldHelpContext = () => useContext(Ctx);
