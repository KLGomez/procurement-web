const roles = { buyer: 'Comprador', approver: 'Aprobador' };
const historicalRoles = {
  REQUESTED: 'buyer', ORDERED: 'buyer', APPROVED: 'approver', REJECTED: 'approver',
};

export function accountLabel(role, id, name) {
  const suffix = /^google:[0-9]{5,}$/.test(id) ? ' · cuenta …' + id.slice(-4) : '';
  return roles[role] ? roles[role] + suffix + ' · ' + name : name;
}

export function auditLabel(event, requestedBy) {
  // Antes de guardar el rol, solo el solicitante podía crear y emitir.
  const role = event.actor_role ?? historicalRoles[event.event];
  const id = event.actor_id ?? (role === 'buyer' ? requestedBy : undefined);
  return accountLabel(role, id, event.actor);
}
