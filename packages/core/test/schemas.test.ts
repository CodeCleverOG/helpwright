import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import type * as z from 'zod';
import {
  ArticleFrontmatter,
  CODE_QUERY_METHODS,
  type CodeQueryMethod,
  ContentLock,
  FaqExport,
  FaqFrontmatter,
  Cond,
  FilePath,
  JSON_SCHEMA_DIR,
  Artifacts,
  ArtifactEdge,
  ArtifactNode,
  HelpwrightConfig,
  Manifest,
  Ncm,
  ProfileModule,
  RpcRequest,
  RpcResponse,
  SymbolId,
  formatPath,
  jsonSchemaFiles,
  kindOfId,
  parsePath,
  parsePlaceholders,
  validate,
} from '../src/index.ts';

const root = join(import.meta.dirname, '..', '..', '..');
const examples = join(root, JSON_SCHEMA_DIR, 'examples');
const readJson = (name: string): unknown => JSON.parse(readFileSync(join(examples, name), 'utf8'));
const readYaml = (name: string): unknown => parseYaml(readFileSync(join(examples, name), 'utf8'));
const clone = <T>(v: T): T => structuredClone(v);

/** Parses `data`, failing the test with readable issues if it's invalid. */
function ok<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const r = validate(schema, data);
  if (!r.ok) expect.fail(r.issues.map((i) => `${i.path}: ${i.message}`).join('\n'));
  return r.value;
}

/** Asserts `data` is invalid and returns the issues as `path: message` lines. */
function bad(schema: z.ZodType, data: unknown): string[] {
  const r = validate(schema, data);
  if (r.ok) expect.fail('expected validation to fail');
  return r.issues.map((i) => `${i.path}: ${i.message}`);
}

const artifacts = readJson('artifacts.json') as z.input<typeof Artifacts>;
const nodeOf = (id: string) => clone(artifacts.nodes.find((n) => n.id === id));

describe('example documents', () => {
  it('the example artifacts are valid and uses every node kind and edge type', () => {
    const parsed = ok(Artifacts, artifacts);
    expect(new Set(parsed.nodes.map((n) => n.kind)).size).toBe(13);
    expect(new Set(parsed.edges.map((e) => e.type)).size).toBe(9);
  });

  it('the example NCM tree is valid and uses every NCM kind', () => {
    const { tree } = readJson('ncm.json') as { tree: unknown };
    ok(Ncm, tree);
    const kinds = new Set<string>();
    JSON.stringify(tree, (key, value: unknown) => {
      if (key === 't' && typeof value === 'string') kinds.add(value);
      return value;
    });
    // `map` is covered by the code-query example (constValue).
    expect([...kinds].sort()).toEqual(
      [
        'closure',
        'conditional',
        'const',
        'expr',
        'invoke',
        'list',
        'literal',
        'map',
        'opaque',
        'ref',
        'repeat',
        'template',
      ].sort(),
    );
  });

  it('every Code Query API method has a valid example request and result', () => {
    const exchanges = readJson('code-query.json') as {
      request: { method: CodeQueryMethod };
      result: unknown;
    }[];
    for (const { request, result } of exchanges) {
      ok(RpcRequest, request);
      ok(CODE_QUERY_METHODS[request.method].result, result);
    }
    expect(exchanges.map((e) => e.request.method).sort()).toEqual(
      Object.keys(CODE_QUERY_METHODS).sort(),
    );
  });

  it('the example profile modules are valid, and single values become lists', () => {
    const core = ok(ProfileModule, readYaml('profile-flutter-core.yaml'));
    expect(core.roles?.icon_button?.invoke).toEqual(['flutter#IconButton']);
    expect(core.effects?.navigate?.[0]?.mode).toBe('push');
    expect(core.conditions?.platform?.['dart:io#Platform.isIOS']).toEqual(['ios']);
    const get = ok(ProfileModule, readYaml('profile-flutter-get.yaml'));
    expect(get.activate_when?.package).toEqual(['get']);
  });

  it('the example helpwright.yaml is valid', () => {
    const config = ok(HelpwrightConfig, readYaml('helpwright.yaml'));
    expect(config.roles?.button?.invoke).toEqual(['+AppButton', '+shoply_ui#BrandButton']);
    expect(config.build.on_stale).toBe('exclude');
  });

  it('the example article frontmatter is valid', () => {
    const text = readFileSync(join(examples, 'article-task.md'), 'utf8');
    const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1];
    const article = ok(ArticleFrontmatter, parseYaml(frontmatter ?? ''));
    expect(article.steps).toHaveLength(4);
    expect(article.reviewed?.at).toBe('2026-11-04');
  });

  it('the example content.lock is valid and has the example artifacts’ hashes', () => {
    const lock = ok(ContentLock, readJson('content.lock'));
    const facts = lock.faqs['faq.reset_your_password']?.facts ?? [];
    expect(facts.length).toBeGreaterThan(0);
    for (const { ref, meaning, text } of facts)
      expect(artifacts.nodes.find((n) => n.id === ref)?.hash).toEqual({ meaning, text });
  });

  it('the example FAQ export is valid', () => {
    const e = ok(FaqExport, readJson('faq-export.json'));
    expect(e.faqs.map((f) => f.id)).toEqual(['faq.reset_your_password', 'faq.sign_in']);
  });
});

describe('common', () => {
  it('formats issue paths readably', () => {
    expect(formatPath(['steps', 2, 'ref'])).toBe('steps[2].ref');
    expect(formatPath([0, 'a'])).toBe('[0].a');
    expect(formatPath([])).toBe('(root)');
  });

  it('accepts relative POSIX paths and URIs, nothing machine-specific', () => {
    for (const p of [
      'lib/a.dart',
      '.helpwright/policies/x.md',
      'package:flutter/src/a.dart',
      'dart:io',
    ])
      ok(FilePath, p);
    for (const p of [
      '/Users/x/a.dart',
      '../a.dart',
      'lib/../a.dart',
      './a.dart',
      'lib\\a.dart',
      'lib/',
      '',
    ]) {
      bad(FilePath, p);
    }
  });

  it('accepts resolved symbol ids only', () => {
    for (const s of [
      'flutter#ElevatedButton',
      'flutter#Navigator.push',
      'dart:io#Platform.isIOS',
      '@scope/pkg#X',
    ]) {
      ok(SymbolId, s);
    }
    for (const s of ['ElevatedButton', 'flutter#', '#X', 'flutter#A.b.c', 'flutter#A b'])
      bad(SymbolId, s);
  });
});

describe('artifact nodes', () => {
  it('requires the id prefix to match the kind', () => {
    const node = { ...nodeOf('action.login.submit'), id: 'screen.login.submit' };
    expect(bad(ArtifactNode, node)).toContain('id: expected a action id');
  });

  it('rejects unknown keys, so typos and drift are caught', () => {
    expect(bad(ArtifactNode, { ...nodeOf('screen.login'), titel: 'x' })).toEqual([
      '(root): Unrecognized key: "titel"',
    ]);
  });

  it('accepts ids in any script and rejects whitespace or empty segments', () => {
    ok(ArtifactNode, nodeOf('string.lit.扫描收据'));
    for (const id of ['string.a b', 'string.', 'string..a', 'string']) {
      bad(ArtifactNode, { ...nodeOf('string.signIn'), id });
    }
  });

  it('text fields reference string nodes only', () => {
    expect(bad(ArtifactNode, { ...nodeOf('action.login.submit'), label: 'Sign in' })).toEqual([
      'label: expected a string id',
    ]);
  });

  it('a string node needs at least one locale', () => {
    expect(bad(ArtifactNode, { ...nodeOf('string.signIn'), values: {} })).toEqual([
      'values: at least one locale is required',
    ]);
  });

  it('platforms is required exactly for platform conditions', () => {
    const platform = nodeOf('condition.platform.not_web') as Record<string, unknown>;
    delete platform['platforms'];
    expect(bad(ArtifactNode, platform)[0]).toMatch(/^platforms: platforms is required/);
    expect(
      bad(ArtifactNode, { ...nodeOf('condition.opaque.login_1'), platforms: ['web'] })[0],
    ).toMatch(/^platforms:/);
  });

  it('hashes are 8 lowercase hex characters and source lines start at 1', () => {
    const node = nodeOf('screen.login');
    if (!node) throw new Error('missing node');
    expect(
      bad(ArtifactNode, { ...node, hash: { meaning: 'ABCDEF12', text: '0f521a75' } }),
    ).toHaveLength(1);
    expect(bad(ArtifactNode, { ...node, source: { ...node.source, line: 0 } })).toHaveLength(1);
  });

  it('kindOfId reads the kind prefix', () => {
    expect(kindOfId('action.login.submit')).toBe('action');
    expect(kindOfId('flow.x')).toBeUndefined();
    expect(kindOfId('nodots')).toBeUndefined();
  });
});

describe('artifact edges', () => {
  it('only allows the documented endpoint kinds', () => {
    expect(bad(ArtifactEdge, { from: 'action.x', type: 'contains', to: 'action.y' })).toEqual([
      'from: expected a screen id',
    ]);
    expect(bad(ArtifactEdge, { from: 'screen.x', type: 'opens', to: 'screen.y' })).toEqual([
      'from: expected a deep_link id',
    ]);
  });

  it('navigates_to needs a known mode; other edges take no mode', () => {
    expect(
      bad(ArtifactEdge, { from: 'action.x', type: 'navigates_to', to: 'screen.y' }),
    ).toHaveLength(1);
    expect(
      bad(ArtifactEdge, {
        from: 'action.x',
        type: 'navigates_to',
        to: 'screen.y',
        mode: 'external',
      }),
    ).toHaveLength(1);
    expect(
      bad(ArtifactEdge, { from: 'screen.x', type: 'contains', to: 'action.y', mode: 'push' }),
    ).toHaveLength(1);
  });

  it('effect edges take sorted, unique condition ids in when; other edges take none', () => {
    const nav = { from: 'action.x', type: 'navigates_to', to: 'screen.y', mode: 'push' };
    ok(ArtifactEdge, { ...nav, when: ['condition.opaque.a', 'condition.state.b'] });
    ok(ArtifactEdge, {
      from: 'action.x',
      type: 'triggers',
      to: 'message.y',
      when: ['condition.a'],
    });
    expect(bad(ArtifactEdge, { ...nav, when: [] })).toHaveLength(1);
    expect(bad(ArtifactEdge, { ...nav, when: ['condition.b', 'condition.a'] })).toEqual([
      'when: expected sorted condition ids without duplicates',
    ]);
    expect(bad(ArtifactEdge, { ...nav, when: ['condition.a', 'condition.a'] })).toHaveLength(1);
    expect(bad(ArtifactEdge, { ...nav, when: ['screen.a'] })).toEqual([
      'when[0]: expected a condition id',
    ]);
    expect(
      bad(ArtifactEdge, {
        from: 'screen.x',
        type: 'contains',
        to: 'action.y',
        when: ['condition.a'],
      }),
    ).toHaveLength(1);
  });

  it('a screen can be a side drawer', () => {
    ok(ArtifactNode, { ...nodeOf('screen.login'), type: 'drawer' });
    expect(bad(ArtifactNode, { ...nodeOf('screen.login'), type: 'popup' })).toHaveLength(1);
  });

  it('a message can have a title; actions can be map features', () => {
    ok(ArtifactNode, { ...nodeOf('message.reset_email_sent'), title: 'string.send' });
    ok(ArtifactNode, { ...nodeOf('action.login.submit'), element: 'map_feature', label: null });
  });

  it('rejects an unknown edge type, including the dropped labeled_by', () => {
    expect(
      bad(ArtifactEdge, { from: 'action.x', type: 'labeled_by', to: 'string.y' }),
    ).toHaveLength(1);
  });
});

describe('artifacts integrity', () => {
  it('keeps a navigation with another trigger (via) apart from the same tap edge', () => {
    const [nav] = artifacts.edges.filter((e) => e.type === 'navigates_to');
    if (!nav) throw new Error('example artifacts have no navigation');
    const ok = clone(artifacts);
    ok.edges.push({ ...clone(nav), via: 'listener' });
    expect(Artifacts.safeParse(ok).success).toBe(true);
    const twice = clone(ok);
    twice.edges.push({ ...clone(nav), via: 'listener' });
    expect(bad(Artifacts, twice)).toContain(
      `edges[${twice.edges.length - 1}]: duplicate navigates_to edge`,
    );
    const wrong = clone(artifacts);
    wrong.edges.push({ ...clone(nav), via: 'timer' } as never);
    expect(Artifacts.safeParse(wrong).success).toBe(false);
  });

  it('rejects duplicate ids and references to missing nodes', () => {
    const broken = clone(artifacts);
    const [first] = artifacts.nodes;
    const [flow] = broken.derived.flows;
    if (!first || !flow) throw new Error('example artifacts are empty');
    broken.nodes.push(clone(first));
    broken.edges.push({ from: 'screen.login', type: 'contains', to: 'action.login.gone' });
    const login = broken.nodes.find((n) => n.id === 'screen.login') as Record<string, unknown>;
    login['title'] = 'string.missing';
    login['texts'] = [{ text: 'string.gone', when: ['condition.gone'] }];
    flow.steps.push('message.gone');
    const [firstEdge] = artifacts.edges;
    if (!firstEdge) throw new Error('example artifacts have no edges');
    broken.edges.push(clone(firstEdge), {
      from: 'action.login.submit',
      type: 'triggers',
      to: 'message.login.invalid_credentials',
      when: ['condition.gone'],
    });
    const issues = bad(Artifacts, broken);
    expect(issues).toContain(
      `edges[${artifacts.edges.length + 1}]: duplicate ${firstEdge.type} edge`,
    );
    expect(issues).toContain(
      `edges[${artifacts.edges.length + 2}].when[0]: unknown node condition.gone`,
    );
    expect(issues).toContain(`nodes[${artifacts.nodes.length}].id: duplicate node id ${first.id}`);
    expect(issues).toContain(`edges[${artifacts.edges.length}].to: unknown node action.login.gone`);
    expect(issues.some((i) => i.endsWith('.title: unknown node string.missing'))).toBe(true);
    expect(issues.some((i) => i.endsWith('.texts[0].text: unknown node string.gone'))).toBe(true);
    expect(issues.some((i) => i.endsWith('.texts[0].when[0]: unknown node condition.gone'))).toBe(
      true,
    );
    expect(issues).toContain('derived.flows[0].steps[5]: unknown node message.gone');
  });

  it('accepts empty artifacts', () => {
    ok(Artifacts, {
      manifest: artifacts.manifest,
      nodes: [],
      edges: [],
      derived: { paths: { entries: [], screens: [] }, flows: [], errors: [], gaps: [] },
    });
  });
});

describe('manifest', () => {
  it('holds no commit or scan time, so the artifacts stay byte-identical for the same code', () => {
    expect(bad(Manifest, { ...artifacts.manifest, commit: 'abc123' })).toEqual([
      '(root): Unrecognized key: "commit"',
    ]);
    expect(
      bad(Manifest, { ...artifacts.manifest, scanned_at: '2026-11-10T10:00:00Z' }),
    ).toHaveLength(1);
  });

  it('tags the schema version and needs a machine-independent app root', () => {
    expect(bad(Manifest, { ...artifacts.manifest, schema_version: 2 })).toHaveLength(1);
    ok(Manifest, { ...artifacts.manifest, schema_version: 0 });
    expect(
      bad(Manifest, {
        ...artifacts.manifest,
        app: { ...artifacts.manifest.app, root: '/home/me/app' },
      }),
    ).toHaveLength(1);
    ok(Manifest, {
      ...artifacts.manifest,
      app: { ...artifacts.manifest.app, root: 'apps/mobile' },
    });
  });
});

describe('NCM', () => {
  const span = { file: 'lib/a.dart', line: 1 };

  it('rejects unknown node kinds and missing spans', () => {
    bad(Ncm, { t: 'widget', span });
    bad(Ncm, { t: 'invoke', symbol: 'flutter#Text', decl: null, args: {} });
  });

  it('argument keys are names or indexes', () => {
    ok(Ncm, {
      t: 'invoke',
      symbol: 'flutter#Text',
      decl: null,
      args: { '0': { t: 'literal', value: 'x' } },
      span,
    });
    bad(Ncm, {
      t: 'invoke',
      symbol: 'flutter#Text',
      decl: null,
      args: { '01': { t: 'literal', value: 'x' } },
      span,
    });
  });

  it('validates conditions structurally', () => {
    ok(Cond, {
      op: 'or',
      args: [
        { op: 'test', value: { t: 'expr', source: 'a' } },
        { op: 'test', value: { t: 'expr', source: 'b' } },
      ],
    });
    bad(Cond, { op: 'and', args: [{ op: 'test', value: { t: 'expr', source: 'a' } }] });
    bad(Cond, { op: 'is', value: { t: 'expr', source: 'a' }, type: 'NotASymbol' });
  });

  it('handles deep nesting', () => {
    let tree: unknown = { t: 'literal', value: 'leaf' };
    for (let i = 0; i < 300; i++) tree = { t: 'list', items: [tree] };
    ok(Ncm, tree);
  });
});

describe('Code Query API', () => {
  it('rejects unknown methods and wrong params', () => {
    bad(RpcRequest, { jsonrpc: '2.0', id: 1, method: 'enclosingConditions', params: {} });
    bad(RpcRequest, { jsonrpc: '2.0', id: 1, method: 'uiTree', params: { declaration: 'x' } });
    bad(RpcRequest, { jsonrpc: '1.0', id: 1, method: 'files', params: {} });
    bad(RpcRequest, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocol_version: 1, root: '/a', sdk_path: null, exclude: [] },
    });
  });

  it('accepts result and error responses', () => {
    ok(RpcResponse, { jsonrpc: '2.0', id: 1, result: { files: [] } });
    ok(RpcResponse, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    bad(RpcResponse, { jsonrpc: '2.0', id: 1 });
  });
});

describe('path expressions', () => {
  it('parses every step kind', () => {
    expect(parsePath('arg.child.text')).toEqual([{ step: 'arg', name: 'child' }, { step: 'text' }]);
    expect(parsePath('arg.0.returns')).toEqual([{ step: 'arg', name: '0' }, { step: 'returns' }]);
    expect(parsePath('receiver')).toEqual([{ step: 'receiver' }]);
    expect(parsePath('arg.0.last')).toEqual([{ step: 'arg', name: '0' }, { step: 'last' }]);
    expect(parsePath('arg.appBar > flutter#AppBar.arg.title')).toEqual([
      { step: 'arg', name: 'appBar' },
      { step: 'is', type: 'flutter#AppBar' },
      { step: 'arg', name: 'title' },
    ]);
    expect(parsePath('arg.leading > flutter#Icon')).toEqual([
      { step: 'arg', name: 'leading' },
      { step: 'is', type: 'flutter#Icon' },
    ]);
  });

  it('reports malformed paths', () => {
    for (const p of [
      '',
      'arg',
      'arg.',
      'arg.child.',
      'label',
      'arg.01',
      'arg.child > AppBar.arg.title',
      'arg.a >',
    ]) {
      expect(typeof parsePath(p)).toBe('string');
    }
  });
});

describe('profile modules', () => {
  const minimal = { activate_when: { package: 'x' } };

  it('needs detect or activate_when', () => {
    expect(bad(ProfileModule, {})).toEqual([
      '(root): a profile module needs detect or activate_when',
    ]);
  });

  it('a rule has exactly one matcher', () => {
    const roles = { button: { invoke: 'flutter#A', call: 'flutter#b', label: 'arg.x' } };
    expect(bad(ProfileModule, { ...minimal, roles })).toEqual([
      'roles.button: a rule needs exactly one of invoke, call or annotation',
    ]);
    bad(ProfileModule, { ...minimal, roles: { button: { label: 'arg.x' } } });
  });

  it('a navigate rule has exactly one of to, route and name', () => {
    const navigate = [{ call: 'flutter#Navigator.push', to: 'arg.1', route: 'arg.1' }];
    expect(bad(ProfileModule, { ...minimal, effects: { navigate } })).toEqual([
      'effects.navigate[0]: a navigate rule needs exactly one of to, route or name',
    ]);
    bad(ProfileModule, { ...minimal, effects: { navigate: [{ call: 'go_router#go' }] } });
    expect(
      ProfileModule.parse({
        ...minimal,
        effects: { navigate: [{ call: 'go_router#GoRouterHelper.goNamed', name: 'arg.0' }] },
      }).effects?.navigate?.[0],
    ).toMatchObject({ name: ['arg.0'], mode: 'push' });
  });

  it('strings rules: a key or a folder, or accessors_of a table', () => {
    const ok = (strings: unknown[]) => ProfileModule.parse({ ...minimal, strings }).strings;
    expect(ok([{ accessors_of: 'arb' }])).toEqual([{ accessors_of: 'arb' }]);
    expect(ok([{ invoke: 'easy_localization#EasyLocalization', folder: 'arg.path' }])).toEqual([
      { invoke: ['easy_localization#EasyLocalization'], folder: ['arg.path'] },
    ]);
    bad(ProfileModule, { ...minimal, strings: [{ call: 'x#tr' }] });
    bad(ProfileModule, { ...minimal, strings: [{ call: 'x#tr', key: 'arg.0', folder: 'arg.1' }] });
    bad(ProfileModule, { ...minimal, strings: [{ accessors_of: 'arb', key: 'arg.0' }] });
  });

  it('state rules and type_arg paths', () => {
    const state = {
      handlers: [{ call: 'bloc#Bloc.on', event: 'type_arg.0', handler: 'arg.0' }],
      listeners: [
        { invoke: 'flutter_bloc#BlocListener', store: 'type_arg.0', listener: 'arg.listener' },
      ],
    };
    expect(ProfileModule.parse({ ...minimal, state }).state?.handlers?.[0]?.event).toEqual([
      'type_arg.0',
    ]);
    expect(parsePath('type_arg.1')).toEqual([{ step: 'type_arg', index: 1 }]);
    expect(parsePath('type_arg.x')).toMatch(/must be followed by an index/);
    expect(parsePath('type_arg')).toMatch(/must be followed by an index/);
    bad(ProfileModule, {
      ...minimal,
      state: { listeners: [{ invoke: 'a#B', listener: 'arg.x' }] },
    });
    bad(ProfileModule, { ...minimal, state: { reducers: [] } });
  });

  it('rejects unknown keys, unknown roles, bad paths and unresolved symbols', () => {
    bad(ProfileModule, { ...minimal, rolez: {} });
    bad(ProfileModule, { ...minimal, roles: { stepper: { invoke: 'flutter#Stepper' } } });
    expect(
      bad(ProfileModule, {
        ...minimal,
        roles: { button: { invoke: 'flutter#A', label: 'child.text' } },
      })[0],
    ).toMatch(/^roles\.button\.label: unknown step "child"/);
    bad(ProfileModule, { ...minimal, roles: { button: { invoke: 'ElevatedButton' } } });
    bad(ProfileModule, { ...minimal, strings: [{ pattern: "'{key}'.tr", key: 'receiver' }] });
  });
});

describe('helpwright.yaml', () => {
  it('an empty file gets the defaults', () => {
    expect(ok(HelpwrightConfig, {})).toEqual({
      default_locale: 'en',
      build: { on_stale: 'block' },
      check: 'warn',
    });
  });

  it('rejects lists that mix + additions with replacing items', () => {
    const roles = { button: { invoke: ['+AppButton', 'OtherButton'] } };
    expect(bad(HelpwrightConfig, { roles })).toEqual([
      'roles.button.invoke: mixes "+" additions with replacing items; use one or the other',
    ]);
  });

  it('checks paths behind a +, and takes no + on condition symbols', () => {
    expect(
      bad(HelpwrightConfig, { roles: { button: { invoke: '+A', label: '+child.text' } } })[0],
    ).toMatch(/unknown step "child"/);
    ok(HelpwrightConfig, { roles: { button: { invoke: '+A', label: ['+arg.text'] } } });
    expect(
      bad(HelpwrightConfig, { conditions: { plan: { '+User.isPremium': 'premium' } } }),
    ).toEqual(['conditions.plan.+User.isPremium: condition symbols take no "+"']);
  });

  it('rejects unknown keys, bad policies and absolute app roots', () => {
    bad(HelpwrightConfig, { exclude: ['lib/debug/**'] });
    bad(HelpwrightConfig, { build: { on_stale: 'ship' } });
    bad(HelpwrightConfig, { apps: [{ root: '/abs' }] });
    bad(HelpwrightConfig, { features: { orders: ['action.x'] } });
  });
});

describe('placeholders', () => {
  it('finds placeholders and ignores other braces', () => {
    const { placeholders, errors } = parsePlaceholders(
      'Tap **{label:action.a}** on {title:screen.b}. Use {curly} text.',
    );
    expect(errors).toEqual([]);
    expect(placeholders.map((p) => [p.kind, p.id, p.index])).toEqual([
      ['label', 'action.a', 6],
      ['title', 'screen.b', 28],
    ]);
  });

  it('reports unknown kinds, non-ids and wrong target kinds', () => {
    expect(
      parsePlaceholders('{button:action.a} {label:Sign in} {title:action.a} {text:}').errors,
    ).toEqual([
      '{button:action.a}: unknown placeholder kind "button" (expected label, title or text)',
      '{label:Sign in}: "Sign in" is not a node id',
      '{title:action.a}: {title:…} takes a screen id, not a action id',
      '{text:}: "" is not a node id',
    ]);
  });

  it('accepts non-English ids', () => {
    expect(parsePlaceholders('{label:action.首页.设置}').errors).toEqual([]);
  });
});

describe('article frontmatter', () => {
  const text = readFileSync(join(examples, 'article-task.md'), 'utf8');
  const article = parseYaml(/^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? '') as Record<
    string,
    unknown
  >;

  it('reports a bad placeholder with the step path', () => {
    const steps = clone(article['steps']) as Record<string, unknown>[];
    steps[1] = { ...steps[1], do: 'Tap {label:screen.login}' };
    expect(bad(ArticleFrontmatter, { ...article, steps })).toEqual([
      'steps[1].do: {label:screen.login}: {label:…} takes a action | field | setting | nav_section id, not a screen id',
    ]);
  });

  it('checks id against type, steps for tasks, review for approval, and duplicates', () => {
    expect(bad(ArticleFrontmatter, { ...article, id: 'reference.reset-password' })).toEqual([
      'id: id must start with "task." to match type',
    ]);
    expect(bad(ArticleFrontmatter, { ...article, steps: [] })).toEqual([
      'steps: a task needs at least one step',
    ]);
    expect(bad(ArticleFrontmatter, { ...article, reviewed: undefined })).toEqual([
      'reviewed: an approved article needs reviewed { by, at }',
    ]);
    const grounded = article['grounded_in'] as unknown[];
    expect(
      bad(ArticleFrontmatter, { ...article, grounded_in: [...grounded, grounded[0]] }),
    ).toHaveLength(1);
  });

  it('a draft without steps or review is fine for non-task types', () => {
    ok(ArticleFrontmatter, {
      id: 'concept.積分',
      type: 'concept',
      title: '什么是积分',
      summary: '积分说明',
      questions: ['积分是什么？'],
      status: 'draft',
    });
  });

  it('rejects uppercase ids, bad version ranges and invalid dates', () => {
    bad(ArticleFrontmatter, { ...article, id: 'task.Reset-Password' });
    bad(ArticleFrontmatter, { ...article, applies_to: 'latest' });
    bad(ArticleFrontmatter, { ...article, reviewed: { by: 'sam', at: '2026-13-01' } });
    ok(ArticleFrontmatter, { ...article, applies_to: '>=2.1.0 <3.0.0-beta.1' });
  });
});

describe('FAQ frontmatter', () => {
  const faq = (kind: string, from: string) => ({
    id: 'faq.change_the_reminder',
    type: 'faq',
    kind,
    title: 'Can I change the reminder time?',
    questions: ['Can I change the reminder time?', 'How do I turn off the reminder?'],
    from,
    grounded_in: [],
    status: 'draft',
  });

  it('a how-to may come from a setting, a meaning not from a task', () => {
    ok(FaqFrontmatter, faq('how_to', 'kb.setting.daily_reminder'));
    ok(FaqFrontmatter, faq('meaning', 'kb.setting.daily_reminder'));
    expect(bad(FaqFrontmatter, faq('meaning', 'kb.task.set_a_reminder'))).toEqual([
      'from: a meaning FAQ is taken from a concept, setting, permission, screen section, not from kb.task.set_a_reminder',
    ]);
    expect(bad(FaqFrontmatter, faq('how_to', 'kb.concept.reminder'))).toHaveLength(1);
  });
});

describe('content.lock and the FAQ export', () => {
  it('reject bad ids, hashes and lines', () => {
    const lock = readJson('content.lock') as { faqs: Record<string, Record<string, unknown>> };
    const entry = lock.faqs['faq.reset_your_password'];
    const locked = (id: string, change: object = {}) => ({
      schema_version: 0,
      faqs: { [id]: { ...entry, ...change } },
    });
    ok(ContentLock, locked('faq.a'));
    // Every format up to this Helpwright's: 0 was the beta's, with the same shapes.
    ok(ContentLock, { ...locked('faq.a'), schema_version: 1 });
    bad(ContentLock, { ...locked('faq.a'), schema_version: 2 });
    ok(ContentLock, locked('faq.a', { facts: [], code: [] }));
    ok(ContentLock, { ...locked('faq.a'), app_version: null, docs_revision: 1 });
    bad(ContentLock, { ...locked('faq.a'), app_version: '2.4.0', docs_revision: 0 });
    bad(ContentLock, { ...locked('faq.a'), app_version: '', docs_revision: 1 });
    bad(ContentLock, locked('Reset password'));
    bad(ContentLock, locked('kb.task.a'));
    bad(ContentLock, locked('faq.a', { file: 'zz' }));
    bad(ContentLock, locked('faq.a', { reviewed: { by: 'x', at: '2026-11-25' } }));
    bad(
      ContentLock,
      locked('faq.a', { code: [{ file: 'lib/a.dart', line: 3, end: 2, hash: '00000000' }] }),
    );
  });

  it('reject an export with nothing in it, a first question that is not the title, unknown related', () => {
    const e = readJson('faq-export.json') as { faqs: Record<string, unknown>[] };
    const [first] = e.faqs;
    const changed = (change: object) => ({ ...e, faqs: [{ ...first, related: [], ...change }] });
    ok(FaqExport, changed({}));
    ok(FaqExport, { ...changed({}), app_version: null, generated_from: null });
    bad(FaqExport, { ...changed({}), docs_revision: 0 });
    bad(FaqExport, { ...changed({}), docs_revision: undefined });
    bad(FaqExport, { ...e, faqs: [] });
    bad(FaqExport, { ...e, generated_from: 'main' });
    bad(FaqExport, changed({ questions: ['Another?'] }));
    bad(FaqExport, changed({ answer_markdown: '' }));
    bad(FaqExport, changed({ related: ['faq.gone'] }));
  });
});

describe('JSON Schema export', () => {
  it('is deterministic', () => {
    expect(jsonSchemaFiles()).toEqual(jsonSchemaFiles());
  });

  it('matches the committed files (run `pnpm schemas` after changing a schema)', () => {
    const dir = join(root, JSON_SCHEMA_DIR);
    const committed = Object.fromEntries(
      readdirSync(dir)
        .filter((f) => f.endsWith('.json'))
        .sort()
        .map((f) => [f, readFileSync(join(dir, f), 'utf8')]),
    );
    expect(committed).toEqual(jsonSchemaFiles());
  });
});
