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

/** Fields the live workflow requires at this stage on top of the screen's own mandatory ones. */
export const extraRequired = (record, form) => (!isEdited(record) ? [] : record.workflow.fields || [])
  .filter((f) => f.required && !f.locked && (!f.dependsOn || form[f.dependsOn]));

/** Labels of those fields that are still empty. */
export const missingExtra = (record, form) => extraRequired(record, form).filter((f) => {
  const v = form[f.key] !== undefined ? form[f.key] : record[f.key];
  return v == null || !String(v).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
}).map((f) => f.label);

/**
 * Stages the signed-in user may send this record back to, or null while the
 * live workflow has not loaded (the screens then keep their fixed buttons).
 */
export const sendBackTargets = (record) => record?.workflow?.sendBackTo ?? null;

/** True when "Send back" already covers this fixed move, so it needs no button of its own. */
export const coveredBySendBack = (record, target) => (sendBackTargets(record) || []).includes(target);

/**
 * The optional stage (Site Head, Customer Comment) this record must visit next
 * because its switch is on, as { toStatus, label }, or null. `form` holds
 * switches changed on screen but not saved yet; the server applies the same rule.
 */
export const requiredOptionalNext = (record, form = {}) =>
  (record?.workflow?.optionalNext || []).find((o) => !!(form[o.setting] ?? record[o.setting])) || null;

/**
 * Whether the signed-in person holds a right on this record: a QmsAction name
 * such as QA_EVALUATION, or EDIT. Until the rights have loaded it says yes and
 * leaves it to the server to refuse.
 */
export const canOn = (record, action) => {
  const can = record?.workflow?.can;
  return can ? can.includes(action) : true;
};

/** True when the signed-in person may move the record to this stage. */
export const canGo = (record, to) => {
  const wf = record?.workflow;
  if (!wf) return true;
  const move = (wf.moves || []).find((m) => m.toStatus === to);
  return move ? move.allowed : true;
};

/** Said in place of the buttons when the current step belongs to somebody else. */
export const READ_ONLY_NOTE = 'You can read this record. This step is done by someone who has the permission for it.';

/**
 * What the action bar should offer.
 *   desc      the stage descriptor, with primary action, label and helper adjusted
 *   next      status the main button leads to (edited workflow only)
 *   extras    other moves [{ to, label, kind }] (edited workflow only)
 *   edited    true when an edited workflow is live
 *   canReject whether to show Reject
 *   allows(to) whether the live flow has this move
 *   canEdit   whether the signed-in person may change the fields now
 *   readOnly  true when the person can neither edit nor move the record on
 */
export const liveActions = (record, desc) => {
  const wf    = record?.workflow;
  const moves = wf?.moves || [];
  // Until the live workflow has loaded, leave it to the server to refuse.
  const canReject = wf ? wf.canReject : true;
  const canEdit  = canOn(record, 'EDIT');
  const readOnly = !!wf && !canEdit && !moves.some((m) => m.allowed);
  const forward  = moves.find((m) => m.kind === 'FORWARD');
  // Buttons the person has no permission for are left out.
  const mayForward = !forward || forward.allowed;
  if (!isEdited(record) || !desc) {
    const own = desc && wf ? {
      ...desc,
      primary:   mayForward ? desc.primary : null,
      secondary: desc.secondary && canGo(record, desc.secondary.target) ? desc.secondary : null,
    } : desc;
    return { desc: own, edited: false, next: null, extras: [], canReject, canEdit, readOnly, allows: () => true };
  }
  const hidden  = (wf.fields || []).filter((f) => !f.visible).map((f) => f.key);
  const extras  = moves.filter((m) => m.allowed && (m.kind === 'OPTION' || m.kind === 'BACK')
                                   && m.toStatus !== 'DEVIATION_SPAWNED'
                                   && !coveredBySendBack(record, m.toStatus))
                       .map((m) => ({ to: m.toStatus, label: m.label, kind: m.kind }));
  const primary = !forward || !mayForward ? null
                : record.status === 'DRAFT' ? 'submit'
                : forward.toStatus === 'CLOSED' ? 'close' : 'approve';
  return {
    edited: true,
    next: forward?.toStatus || null,
    extras,
    canReject,
    canEdit,
    readOnly,
    allows: (to) => moves.some((m) => m.toStatus === to),
    desc: {
      ...desc,
      fields: desc.fields?.filter((f) => !hidden.includes(f)),
      primary,
      primaryLabel: forward?.label,
      secondary: null,          // replaced by `extras`
      helper: wf.nextChanged
        ? `Complete this stage, then send the record on. Next step: ${forward ? forward.toName : 'none set in the workflow'}.`
        : desc.helper,
    },
  };
};
