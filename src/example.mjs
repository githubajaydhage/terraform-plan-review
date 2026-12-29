// A made-up plan with a bit of everything
const rc = (address, actions, before, after, more = {}) => ({ address, mode: 'managed', type: address.split('.').at(-2), name: address.split('.').at(-1), ...(address.startsWith('module.') && { module_address: address.split('.').slice(0, 2).join('.') }), change: { actions, before, after, after_unknown: {}, before_sensitive: {}, after_sensitive: {}, ...more } });
export const EXAMPLE = {
  format_version: '1.2', terraform_version: '1.14.3',
  resource_changes: [
    rc('module.data.aws_db_instance.orders', ['delete', 'create'], { identifier: 'orders', engine_version: '17.4', instance_class: 'db.r7g.large', storage_encrypted: false, password: 'old', deletion_protection: true }, { identifier: 'orders', engine_version: '17.4', instance_class: 'db.r7g.large', storage_encrypted: true, password: 'new', deletion_protection: true }, { replace_paths: [['storage_encrypted']], after_unknown: { endpoint: true }, before_sensitive: { password: true }, after_sensitive: { password: true } }),
    rc('aws_security_group.bastion', ['update'], { name: 'bastion', ingress: [{ from_port: 22, to_port: 22, protocol: 'tcp', cidr_blocks: ['10.0.0.0/8'] }] }, { name: 'bastion', ingress: [{ from_port: 22, to_port: 22, protocol: 'tcp', cidr_blocks: ['0.0.0.0/0'] }] }),
    rc('module.data.aws_s3_bucket.reports_old', ['delete'], { bucket: 'reports-old', force_destroy: true }, null),
    rc('aws_iam_policy.deploy', ['create'], null, { name: 'deploy', policy: '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":"*","Resource":"*"}]}' }, { after_unknown: { arn: true, id: true } }),
    rc('aws_launch_template.workers', ['delete', 'create'], { name: 'workers-a', image_id: 'ami-0aa' }, { name: 'workers-b', image_id: 'ami-0bb' }, { replace_paths: [['name']] }),
    rc('aws_eks_node_group.workers', ['update'], { node_group_name: 'workers', scaling_config: [{ desired_size: 3, max_size: 6, min_size: 3 }], tags: { team: 'platform' } }, { node_group_name: 'workers', scaling_config: [{ desired_size: 5, max_size: 10, min_size: 3 }], tags: { team: 'platform', cost: 'shared' } }),
    rc('aws_cloudwatch_log_group.api', ['create'], null, { name: '/api', retention_in_days: 30 }, { after_unknown: { arn: true, id: true } }),
    rc('aws_vpc.main', ['no-op'], { cidr_block: '10.0.0.0/16' }, { cidr_block: '10.0.0.0/16' }),
  ],
};
