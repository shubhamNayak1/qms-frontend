/**
 * Keeps the record screens in step with the workflow that is live for the
 * module. `record.workflow` comes from GET /qms/{type}/{id}/workflow.
 *
 * With the built-in workflow every helper returns the screen's own wording and
 * stages unchanged. With an edited one, stages, button names and next steps
 * come from the live flow.
 */
const isEdited = (record) => record?.workflow?.source === 'CUSTOM';

const visitedStatuses = (record) => {
  const seen = new Set(['DRAFT', record?.status]);
  (record?.statusHistory || []).forEach((h) => { seen.add(h.fromStatus); seen.add(h.toStatus); });
  return seen;
};

/**
 * Order and trim a screen's stage list to the live route. Stages this record
 * already went through stay visible even if the route no longer has them.
 */
export const liveStages = (stages, record) => {
  if (!isEdited(record)) return stages;
  const route   = record.workflow.route || [];
  const visited = visitedStatuses(record);
  const statusOf = (s) => s.status || s.key;
  const rank = (s) => route.findIndex((r) => r.status === statusOf(s));

  // `after`: a second visit to the same status is shown behind that stage.
  const place = (s) => {
    const behind = s.after ? rank({ key: s.after }) : -1;
    return behind >= 0 ? behind + 0.5 : rank(s);
  };

  const kept = stages.filter((s) => rank(s) >= 0).sort((a, b) => place(a) - place(b));
  // Visited stages that left the route go back next to their usual neighbour.
  stages.filter((s) => rank(s) < 0 && visited.has(statusOf(s))).forEach((s) => {
    const next = stages.slice(stages.indexOf(s) + 1).find((n) => kept.includes(n));
    kept.splice(next ? kept.indexOf(next) : kept.length, 0, s);
  });

  const current = kept.findIndex((s) => statusOf(s) === record.status);
  return kept.map((s, i) => {
    const unused = i < current && !visited.has(statusOf(s));
    const { flag, ...rest } = s;
    return {
      ...rest,
      optional: unused || !!route.find((r) => r.status === statusOf(s))?.optional,
      skipReason: unused ? 'Not used for this record' : null,
    };
  });
};

/**
 * What the action bar should offer.
 *   desc      the stage descriptor, with primary action, label and helper adjusted
 *   next      status the main button leads to (edited workflow only)
 *   extras    other moves [{ to, label, kind }] (edited workflow only)
 *   edited    true when an edited workflow is live
 *   canReject whether to show Reject
 *   allows(to) whether the live flow has this move
 */
export const liveActions = (record, desc) => {
  const wf    = record?.workflow;
  const moves = wf?.moves || [];
  // Until the live workflow has loaded, leave it to the server to refuse.
  const canReject = wf ? wf.canReject : true;
  if (!isEdited(record) || !desc) {
    return { desc, edited: false, next: null, extras: [], canReject, allows: () => true };
  }
  const forward = moves.find((m) => m.kind === 'FORWARD');
  const extras  = moves.filter((m) => (m.kind === 'OPTION' || m.kind === 'BACK')
                                   && m.toStatus !== 'DEVIATION_SPAWNED')
                       .map((m) => ({ to: m.toStatus, label: m.label, kind: m.kind }));
  const primary = !forward ? null
                : record.status === 'DRAFT' ? 'submit'
                : forward.toStatus === 'CLOSED' ? 'close' : 'approve';
  return {
    edited: true,
    next: forward?.toStatus || null,
    extras,
    canReject,
    allows: (to) => moves.some((m) => m.toStatus === to),
    desc: {
      ...desc,
      primary,
      primaryLabel: forward?.label,
      secondary: null,          // replaced by `extras`
      helper: wf.nextChanged
        ? `Complete this stage, then send the record on. Next step: ${forward ? forward.toName : 'none set in the workflow'}.`
        : desc.helper,
    },
  };
};
