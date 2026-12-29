// Reads the JSON of `terraform show -json plan.out` and says what deserves a second look.
export const ACTIONS = { replace: 'Replace', delete: 'Destroy', update: 'Change', create: 'Create', forget: 'Forget', read: 'Read', 'no-op': 'Keep' };
export const LEVELS = { stop: 'Stop and look', check: 'Check' };
// Losing one of these means losing data, or everything that depends on it
const DATA = /^(aws_(db_instance|rds_cluster|rds_cluster_instance|dynamodb_table|s3_bucket|efs_file_system|ebs_volume|elasticache_\w+|opensearch_domain|msk_cluster|redshift_cluster|docdb_cluster|neptune_cluster|kms_key|secretsmanager_secret|backup_vault)|azurerm_(\w*sql\w*_(server|database)|postgresql_flexible_server|mysql_flexible_server|cosmosdb_\w+|storage_account|storage_container|managed_disk|key_vault|key_vault_key|redis_cache)|google_(sql_database_instance|sql_database|storage_bucket|compute_disk|bigquery_dataset|bigquery_table|spanner_\w+|firestore_database|kms_crypto_key|redis_instance)|kubernetes_(persistent_volume|persistent_volume_claim|namespace)(_v1)?)$/;
const PLATFORM = /^(aws_(eks_cluster|vpc|route53_zone|lb)|azurerm_(kubernetes_cluster|virtual_network|dns_zone)|google_(container_cluster|compute_network|dns_managed_zone))$/;
const WORLD = new Set(['0.0.0.0/0', '::/0', '*', 'Internet', 'Any', 'any']);
const list = v => v === null || v === undefined ? [] : Array.isArray(v) ? v : [v];

export function actionOf(change) {
  const a = change?.actions || [];
  return a.includes('delete') && a.includes('create') ? 'replace' : a[0] || 'no-op';
}
const path = p => p.map((x, i) => typeof x === 'number' ? `[${x}]` : (i ? '.' : '') + x).join('');
const plain = v => v !== null && typeof v === 'object';
// Every attribute that changes. Sensitive values never leave this function.
export function diff(change) {
  const out = [], hide = (s, k) => (s === true ? true : s?.[k]);
  const text = v => v === undefined || v === null ? null : typeof v === 'string' ? v : JSON.stringify(v);
  const walk = (b, a, un, sb, sa, at) => {
    if (sb === true || sa === true) { if (JSON.stringify(b) !== JSON.stringify(a) || un === true) out.push({ path: path(at), secret: true }); return; }
    if (un === true) { out.push({ path: path(at), before: text(b), unknown: true }); return; }
    if (plain(b) && plain(a) && Array.isArray(b) === Array.isArray(a) || (plain(un) && (plain(a) || plain(b)))) { for (const k of new Set([...Object.keys(b || {}), ...Object.keys(a || {}), ...Object.keys(un || {})])) walk(b?.[k], a?.[k], hide(un, k), hide(sb, k), hide(sa, k), [...at, Array.isArray(a || b) ? +k : k]); return; }
    if (JSON.stringify(b ?? null) !== JSON.stringify(a ?? null)) {
      const masked = [sb, sa].some(s => plain(s) && JSON.stringify(s).includes('true'));
      out.push(masked ? { path: path(at), secret: true } : { path: path(at), before: text(b), after: text(a) });
    }
  };
  walk(change.before ?? {}, change.after ?? {}, change.after_unknown ?? {}, change.before_sensitive, change.after_sensitive, []);
  return out;
}

function openPorts(type, a) {
  const rules = [], add = (from, to, sources, proto) => { if (list(sources).some(s => WORLD.has(s))) rules.push({ from: Number(from), to: Number(to), all: String(proto) === '-1' || /^(all|\*)$/i.test(String(proto)) && (from ?? '*') === '*' }); };
  if (type === 'aws_security_group' || type === 'aws_default_security_group') for (const r of list(a.ingress)) add(r.from_port, r.to_port, [...list(r.cidr_blocks), ...list(r.ipv6_cidr_blocks)], r.protocol);
  if (type === 'aws_security_group_rule' && a.type === 'ingress') add(a.from_port, a.to_port, [...list(a.cidr_blocks), ...list(a.ipv6_cidr_blocks)], a.protocol);
  if (type === 'aws_vpc_security_group_ingress_rule') add(a.from_port, a.to_port, [a.cidr_ipv4, a.cidr_ipv6], a.ip_protocol);
  if (type === 'azurerm_network_security_rule' && /inbound/i.test(a.direction) && /allow/i.test(a.access)) for (const p of [...list(a.destination_port_range), ...list(a.destination_port_ranges)]) { const [f, t = f] = String(p).split('-'); add(f === '*' ? 0 : f, f === '*' ? 65535 : t, [a.source_address_prefix, ...list(a.source_address_prefixes)], a.protocol); }
  if (type === 'google_compute_firewall' && a.direction !== 'EGRESS') for (const r of list(a.allow)) for (const p of list(r.ports).length ? r.ports : ['0-65535']) { const [f, t = f] = String(p).split('-'); add(f, t, a.source_ranges, r.protocol); }
  return rules.filter(r => r.all || !((r.from === 443 && r.to === 443) || (r.from === 80 && r.to === 80))).map(r => r.all || (r.from <= 0 && r.to >= 65535) ? 'every port' : r.from === r.to ? `port ${r.from}` : `ports ${r.from} to ${r.to}`);
}
function wideOpen(policy) {
  let p = policy; if (typeof p === 'string') { try { p = JSON.parse(p); } catch { return false; } }
  return list(p?.Statement).some(s => s.Effect === 'Allow' && list(s.Action).some(x => x === '*' || x === '*:*') && list(s.Resource).includes('*'));
}

function look(r, action) {
  const out = [], b = r.change.before || {}, a = r.change.after || {}, say = (level, message, why) => out.push({ level, address: r.address, message, why });
  const gone = action === 'delete' || action === 'replace';
  if (gone && DATA.test(r.type)) say('stop', action === 'replace' ? 'This is destroyed and created again, empty' : 'This is destroyed, with the data in it', 'Check that a backup exists and that you have restored it at least once.');
  else if (gone && PLATFORM.test(r.type)) say('stop', action === 'replace' ? 'This is destroyed and built again' : 'This is destroyed', 'Everything that runs in it or points to it goes down as well.');
  else if (action === 'replace') say('check', 'This is replaced, not changed', 'It may be gone for a moment. If that matters, look at create_before_destroy.');
  if (gone) return out;
  const was = action === 'update' ? openPorts(r.type, b) : [];
  for (const p of new Set(openPorts(r.type, a))) if (!was.includes(p)) say('stop', `This opens ${p} to the whole internet`, 'Bots find an open port within minutes. Allow only the addresses that need it.');
  if (/^aws_(iam_policy|iam_role_policy|iam_user_policy|iam_group_policy)$/.test(r.type) && wideOpen(a.policy) && !wideOpen(b.policy)) say('stop', 'This policy allows every action on every resource', 'Whoever holds it owns the account.');
  if (a.policy_arn?.endsWith?.('/AdministratorAccess') && !b.policy_arn) say('stop', 'This hands out AdministratorAccess', 'Whoever holds it owns the account.');
  if (/^google_project_iam_(member|binding)$/.test(r.type) && ['roles/owner', 'roles/editor'].includes(a.role) && a.role !== b.role) say('stop', `This hands out ${a.role}`, 'The role reaches everything in the project.');
  if ([...list(a.members), a.member].some(m => m === 'allUsers' || m === 'allAuthenticatedUsers')) say('stop', 'This gives access to everyone on the internet', 'Fine for a public website, not for anything else.');
  if (/^public-read/.test(a.acl || '') && a.acl !== b.acl) say('stop', 'This bucket becomes readable by everyone', 'Fine for a public website, not for anything else.');
  if (a.publicly_accessible === true && b.publicly_accessible !== true || a.public_network_access_enabled === true && b.public_network_access_enabled !== true && DATA.test(r.type)) say('stop', 'This database can be reached from the internet', 'Put it in a private network and reach it from there.');
  if (b.deletion_protection === true && a.deletion_protection === false) say('stop', 'This turns off deletion protection', 'The next plan could destroy it without asking twice.');
  if (/^aws_(db_instance|rds_cluster|efs_file_system|ebs_volume)$/.test(r.type) && (a.storage_encrypted === false || a.encrypted === false) && action === 'create') say('check', 'The data is not encrypted on disk', 'Turning it on later means replacing it.');
  if (typeof b.backup_retention_period === 'number' && a.backup_retention_period === 0 && b.backup_retention_period > 0 || a.skip_final_snapshot === true && b.skip_final_snapshot === false) say('check', 'This weakens the backups', 'Make sure that is the plan.');
  return out;
}

export function review(plan) {
  if (!plan || typeof plan !== 'object' || !Array.isArray(plan.resource_changes)) throw new Error((plan?.values && typeof plan.values === 'object') || plan?.version === 4 ? 'This is a state, not a plan. Run terraform plan -out=plan.out first.' : 'This is not the JSON of a Terraform plan. Use: terraform show -json plan.out');
  const all = plan.resource_changes.filter(r => r.mode !== 'data').map(r => ({ address: r.address, type: r.type, module: r.module_address || '', action: actionOf(r.change), why: (r.change.replace_paths || []).map(path), changes: diff(r.change), raw: r }));
  const count = Object.fromEntries(Object.keys(ACTIONS).map(a => [a, all.filter(r => r.action === a).length]));
  const findings = all.flatMap(r => look(r.raw, r.action)).sort((x, y) => Object.keys(LEVELS).indexOf(x.level) - Object.keys(LEVELS).indexOf(y.level));
  const order = Object.keys(ACTIONS), resources = all.filter(r => !['no-op', 'read'].includes(r.action)).sort((x, y) => order.indexOf(x.action) - order.indexOf(y.action) || x.address.localeCompare(y.address)).map(({ raw, ...r }) => r);
  return { count, findings, resources, terraform: plan.terraform_version, drift: (plan.resource_drift || []).length };
}
export function headline({ count, findings }) {
  const stops = new Set(findings.filter(f => f.level === 'stop').map(f => f.address)).size, gone = count.delete + count.replace;
  if (!gone && !count.update && !count.create && !count.forget) return 'This plan changes nothing';
  const parts = [[gone, 'destroys'], [count.update, 'changes'], [count.create + count.replace, 'creates']].filter(([n]) => n).map(([n, w]) => `${w} ${n}`);
  return `This plan ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]}${stops ? `. Look at ${stops} before you apply it` : ''}`;
}
export function markdown(r) {
  const lines = [`### ${headline(r)}`, ''];
  for (const f of r.findings) lines.push(`- **${LEVELS[f.level]}:** \`${f.address}\`. ${f.message}. ${f.why}`);
  if (r.findings.length) lines.push('');
  lines.push('| Action | Resource | What changes |', '|---|---|---|', ...r.resources.slice(0, 50).map(x => `| ${ACTIONS[x.action]} | \`${x.address}\` | ${x.action === 'create' || x.action === 'delete' ? '' : x.changes.slice(0, 5).map(c => `\`${c.path}\``).join(', ') + (x.changes.length > 5 ? ` and ${x.changes.length - 5} more` : '')} |`));
  if (r.resources.length > 50) lines.push('', `${r.resources.length - 50} more are not shown.`);
  return lines.join('\n') + '\n';
}
