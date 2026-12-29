import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { EXAMPLE } from '../src/example.mjs';
import { actionOf, diff, headline, markdown, review } from '../src/review.mjs';

const plan = (type, actions, before, after, more) => ({ resource_changes: [{ address: `${type}.x`, mode: 'managed', type, change: { actions, before, after, ...more } }] });
const says = (...a) => review(plan(...a)).findings.map(f => `${f.level}: ${f.message}`);
const open = (type, after) => says(type, ['create'], null, after);

test('the example, from start to end', () => {
  const r = review(EXAMPLE);
  assert.deepEqual([r.count.replace, r.count.delete, r.count.update, r.count.create, r.count['no-op']], [2, 1, 2, 2, 1]);
  assert.equal(headline(r), 'This plan destroys 3, changes 2 and creates 4. Look at 4 before you apply it');
  assert.deepEqual(r.resources.find(x => x.type === 'aws_db_instance').why, ['storage_encrypted']);
});
test('actions', () => { assert.equal(actionOf({ actions: ['create', 'delete'] }), 'replace'); assert.equal(actionOf({ actions: ['no-op'] }), 'no-op'); });
test('sensitive values never come out', () => {
  assert.ok(!JSON.stringify(review(EXAMPLE)).includes('"old"') && !markdown(review(EXAMPLE)).includes('"new"'));
  for (const [b, a, sb, sa] of [[{ p: 'S3CRET1' }, { p: 'S3CRET2' }, { p: true }, {}], [{ c: [{ k: 'S3CRET1' }] }, { c: [] }, { c: [{ k: true }] }, {}], [{ m: { a: 'S3CRET1' } }, null, { m: true }, false], [null, { m: { a: 'S3CRET1' } }, false, { m: { a: true } }], [{ a: 'S3CRET1' }, { a: 'S3CRET2' }, true, true]])
    assert.ok(!JSON.stringify(diff({ before: b, after: a, before_sensitive: sb, after_sensitive: sa })).includes('S3CRET'), JSON.stringify([b, a]));
});
test('changes inside lists and values known later', () => {
  assert.deepEqual(diff({ before: { a: [{ n: 1 }], k: 1 }, after: { a: [{ n: 2 }], k: 1 }, after_unknown: { id: true } }), [{ path: 'a[0].n', before: '1', after: '2' }, { path: 'id', before: null, unknown: true }]);
});
test('losing data stops you, replacing a template does not', () => {
  for (const t of ['aws_db_instance', 'aws_s3_bucket', 'azurerm_mssql_database', 'azurerm_storage_account', 'google_sql_database_instance', 'kubernetes_persistent_volume_claim_v1', 'aws_vpc', 'google_container_cluster']) assert.match(says(t, ['delete'], {}, null)[0], /^stop/, t);
  assert.match(says('aws_launch_template', ['delete', 'create'], {}, {})[0], /^check/); assert.deepEqual(says('aws_launch_template', ['delete'], {}, null), []);
});
test('ports that open to the world, on three clouds', () => {
  assert.match(open('aws_security_group', { ingress: [{ from_port: 22, to_port: 22, protocol: 'tcp', cidr_blocks: ['0.0.0.0/0'] }] })[0], /port 22/);
  assert.match(open('aws_security_group_rule', { type: 'ingress', from_port: 0, to_port: 0, protocol: '-1', ipv6_cidr_blocks: ['::/0'] })[0], /every port/);
  assert.match(open('aws_vpc_security_group_ingress_rule', { from_port: 5432, to_port: 5433, ip_protocol: 'tcp', cidr_ipv4: '0.0.0.0/0' })[0], /ports 5432 to 5433/);
  assert.match(open('azurerm_network_security_rule', { direction: 'Inbound', access: 'Allow', protocol: 'Tcp', destination_port_range: '3389', source_address_prefix: '*' })[0], /port 3389/);
  assert.match(open('google_compute_firewall', { allow: [{ protocol: 'tcp', ports: ['8000-9000'] }], source_ranges: ['0.0.0.0/0'] })[0], /ports 8000 to 9000/);
});
test('normal openings are quiet', () => {
  assert.deepEqual(open('aws_security_group', { ingress: [{ from_port: 443, to_port: 443, protocol: 'tcp', cidr_blocks: ['0.0.0.0/0'] }, { from_port: 22, to_port: 22, protocol: 'tcp', cidr_blocks: ['10.0.0.0/8'] }] }), []);
  const same = { ingress: [{ from_port: 22, to_port: 22, protocol: 'tcp', cidr_blocks: ['0.0.0.0/0'] }] };
  assert.deepEqual(says('aws_security_group', ['update'], same, { ...same, tags: {} }), []);
});
test('rights, exposure and protection', () => {
  const all = '{"Statement":{"Effect":"Allow","Action":["*"],"Resource":"*"}}';
  assert.match(open('aws_iam_policy', { policy: all })[0], /every action/); assert.deepEqual(open('aws_iam_policy', { policy: '{"Statement":[{"Effect":"Allow","Action":"s3:Get*","Resource":"*"}]}' }), []);
  assert.match(open('aws_iam_role_policy_attachment', { policy_arn: 'arn:aws:iam::aws:policy/AdministratorAccess' })[0], /AdministratorAccess/);
  assert.match(open('google_project_iam_member', { role: 'roles/owner', member: 'user:a@b.c' })[0], /roles\/owner/); assert.match(open('google_storage_bucket_iam_member', { role: 'roles/storage.objectViewer', member: 'allUsers' })[0], /everyone/);
  assert.match(open('aws_db_instance', { publicly_accessible: true, storage_encrypted: true })[0], /from the internet/);
  assert.match(says('aws_db_instance', ['update'], { deletion_protection: true }, { deletion_protection: false })[0], /deletion protection/);
});
test('wrong files are explained', () => { assert.throws(() => review({ version: 4 }), /a state, not a plan/); assert.throws(() => review([]), /terraform show -json/); assert.equal(headline(review({ resource_changes: [] })), 'This plan changes nothing'); });
test('the command stops a pipeline only for serious findings', () => {
  const run = (input, ...args) => spawnSync('node', ['cli.mjs', ...args], { input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8' });
  assert.equal(run(EXAMPLE).status, 1); assert.equal(run(EXAMPLE, '--warn-only').status, 0); assert.match(run(EXAMPLE, '--markdown').stdout, /^### This plan/);
  assert.equal(run(plan('aws_launch_template', ['update'], { a: 1 }, { a: 2 })).status, 0); assert.equal(run('nope').status, 2);
});
