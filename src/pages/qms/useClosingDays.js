import React, { useEffect, useState } from 'react';
import { listTcdPolicyApi } from '../../api/tcdPolicyApi';

/** Days within which a record of this type must be closed (Admin > Policies). null until known. */
const useClosingDays = (moduleKey) => {
  const [days, setDays] = useState(null);
  useEffect(() => {
    let on = true;
    listTcdPolicyApi()
      .then(({ data }) => on && setDays((data?.data || []).find((p) => p.moduleKey === moduleKey)?.maxDays ?? null))
      .catch(() => {});
    return () => { on = false; };
  }, [moduleKey]);
  return days;
};

/** "Close within 60 days, or ask for a target-date extension." with the number of this installation. */
export const ClosingDaysNote = ({ moduleKey }) => {
  const days = useClosingDays(moduleKey);
  return days == null ? null : <>Close within <strong>{days} days</strong>, or request a target-date extension.</>;
};

export default useClosingDays;
