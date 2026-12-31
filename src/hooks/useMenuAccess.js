import { useMemo } from 'react';
import { useAuth } from '../store/AuthContext';

/**
 * Phase 4 Stage 7L — reusable menu-gating hook.
 *
 * Centralises the "is this menu / tab / route visible to the current
 * user?" check so pages and layouts don't re-implement the same
 * (hasAnyPermission || canAccessModule || isSuperAdmin || hasRole)
 * boilerplate.
 *
 * Accepts either a single menu descriptor or an array of them:
 *   { perms?: string[], module?: string, roles?: string[], always?: boolean }
 *
 *   • perms   — "any-of" permission codes (SYSTEM_OVERRIDE bypasses)
 *   • module  — moduleAccess key (USER, QMS, DMS, LMS, REPORT, AUDIT, ...)
 *   • roles   — "any-of" role names, as a legacy fallback during rollouts
 *   • always  — true forces visibility (e.g. Version tab)
 *
 * An empty perms/roles array is "no constraint". The module gate only
 * applies when moduleAccess is present on the /auth/me payload; a
 * missing key defaults to allowed so we never silently hide things
 * on an older backend.
 *
 * Returns:
 *   {
 *     isVisible,                // overall boolean for the single input
 *     items,                    // array variant: each with { ...input, isVisible }
 *     firstVisibleKey,          // helper for tabbed pages choosing a default tab
 *   }
 */
export default function useMenuAccess(input) {
  const { hasAnyPermission, hasRole, isSuperAdmin, canAccessModule, hasProduct } = useAuth();

  return useMemo(() => {
    const check = (desc) => {
      if (!desc) return false;
      if (desc.always) return true;
      if (!hasProduct(desc.module)) return false;
      if (isSuperAdmin) return true;
      if (desc.module && !canAccessModule(desc.module)) return false;
      const permsOk = !desc.perms || desc.perms.length === 0
        ? true
        : hasAnyPermission(desc.perms);
      const rolesOk = !desc.roles || desc.roles.length === 0
        ? false
        : desc.roles.some((r) => hasRole(r));
      // When neither perms nor roles are set (and the module passes)
      // treat the item as visible — a bare moduleAccess gate is enough.
      if ((!desc.perms || desc.perms.length === 0)
          && (!desc.roles || desc.roles.length === 0)) {
        return true;
      }
      return permsOk || rolesOk;
    };

    if (Array.isArray(input)) {
      const items = input.map((d) => ({ ...d, isVisible: check(d) }));
      const firstVisible = items.find((i) => i.isVisible);
      return {
        isVisible: items.some((i) => i.isVisible),
        items,
        firstVisibleKey: firstVisible?.key || null,
      };
    }
    return {
      isVisible: check(input),
      items: [],
      firstVisibleKey: null,
    };
  }, [input, hasAnyPermission, hasRole, isSuperAdmin, canAccessModule, hasProduct]);
}
