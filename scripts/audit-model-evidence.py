"""Offline catalog triage. External snapshots optional. Run from the repository root."""
import argparse
import collections
import csv
import json
import math
import re
import tomllib
from datetime import date
from pathlib import Path
from urllib.parse import urlparse

parser = argparse.ArgumentParser()
parser.add_argument('--catalog', default='src/data/models.json')
parser.add_argument('--router', help='OpenRouter /api/v1/models JSON')
parser.add_argument('--lite', help='LiteLLM model_prices_and_context_window.json')
parser.add_argument('--gateway', help='models.dev {slug: {path, sha, content}} TOML bundle')
parser.add_argument('--as-of', default=date.today().isoformat())
parser.add_argument('--out', default='model-review.csv')
args = parser.parse_args()
read = lambda p: json.loads(Path(p).read_text(encoding='utf8')) if p else {}
models = read(args.catalog)
feed = read(args.router)
routers = feed.get('data', [])
assert len(routers) == feed.get('total_count', len(routers)), 'Incomplete router feed'
lite, gateway = read(args.lite), read(args.gateway)
keys = {k: collections.Counter(m.get(k) for m in models) for k in ['slug', 'id']}
index = {m['slug']: m for m in models}
norm = lambda s: re.sub('[^a-z0-9]+', '-', s.lower()).strip('-')
num = lambda v: type(v) in (int, float) and math.isfinite(v) and v >= 0
valid = lambda s: isinstance(s, str) and urlparse(s).scheme == 'https' and bool(urlparse(s).hostname)
end = date.fromisoformat(args.as_of)
rows = []
prices = ['inputPer1M', 'outputPer1M', 'cachedInputPer1M', 'cacheWritePer1M']
domains = 'ag co re mm kn ml if ma'.split()


def check_date(s, path):
    try:
        if date.fromisoformat(s[:10]) > end:
            flags.add('future:' + path)
    except (TypeError, ValueError):
        flags.add('date:' + path)


def walk(obj, path=''):
    if isinstance(obj, list):
        for i, v in enumerate(obj):
            walk(v, f'{path}[{i}]')
    elif isinstance(obj, dict):
        for k, v in obj.items():
            name = path + '.' + k
            if v is None:
                continue
            if k in ('lastVerified', 'date', 'releaseDate', 'timestamp', 'observedAt'):
                check_date(v, name)
            if k == 'sourceUrl' and not valid(v):
                flags.add('url:' + name)
            if k in prices + ['tokPerSec', 'latencyMs', 'batchDiscount', 'amountUsd', 'maxOutputTokens',
                              'longContextThresholdTokens', 'longContextMultiplierInput',
                              'longContextMultiplierOutput', 'tokensPerSecond'] and not num(v):
                flags.add('numeric:' + name)
            if k == 'batchDiscount' and num(v) and v > 1:
                flags.add('discount:' + name)
            if isinstance(v, str) and re.search(r'<script\b|javascript:|[\x00-\x08]', v, re.I):
                flags.add('text:' + name)
            walk(v, name)
        for k in prices[:3]:
            mirror = k.replace('Per1M', 'PricePer1M')
            if mirror in obj and k in obj and obj[k] != obj[mirror]:
                flags.add('alias:' + path + '.' + k)
        for k in ['input', 'output']:
            rate = obj.get(k + 'Per1M')
            b = obj.get('batch' + k.capitalize() + 'PricePer1M')
            discount = obj.get('batchDiscount')
            if num(rate) and num(b) and num(discount) and abs(rate * (1-discount) - b) > 1e-7:
                flags.add('batch:' + path + '.' + k)


def compare(obj, rates):
    compared = [k for k, v in zip(prices, rates) if num(v) and num(obj.get(k))]
    diff = [k for k, v in zip(prices, rates) if k in compared and abs(obj[k]-v) > 1e-7]
    return 'diff ' + ','.join(diff) if diff else 'match ' + ','.join(compared) if compared else 'no overlap'


def per_million(v):
    return None if v is None or float(v) < 0 else round(float(v) * 1_000_000, 9)


for m in models:
    slug = m['slug']
    flags = set()
    walk(m)
    for key in keys:
        if not m.get(key) or keys[key][m[key]] != 1:
            flags.add('identity:' + key)
    if not re.fullmatch('[a-z0-9]+(-[a-z0-9]+)*', slug) or not m.get('provider') or not m.get('name'):
        flags.add('identity')
    chain, item = set(), m
    while item.get('successorSlug'):
        if item['slug'] in chain:
            flags.add('cycle')
            break
        chain.add(item['slug'])
        if item['successorSlug'] not in index:
            flags.add('missing_successor')
            break
        item = index[item['successorSlug']]
    if m.get('status') != m.get('lifecycleStatus'):
        flags.add('status_alias')
    for key in ('pricing', 'benchmark', 'speed', 'capability', 'license', 'lifecycle'):
        p = m.get(key+'Provenance') or {}
        if p.get('status') == 'Verified' and not valid(p.get('sourceUrl')):
            flags.add('verified_missing_url:' + key)
    if m['modality'] == 'text' and any(m.get(k) is None for k in prices[:2]):
        flags.add('missing_text_rate')
    if m['modality'] == 'text' and not m.get('maxOutputTokens'):
        flags.add('missing_output_limit')
    if m.get('tpdLimit') and str(m['tpdLimit']).isdigit():
        flags.add('ambiguous_daily_limit')
    if m.get('score') != m.get('qualityScore'):
        flags.add('score_alias')
    if (m.get('score') is not None or any(m.get(k) is not None for k in domains)) and m['benchmarkProvenance']['status'] != 'Verified':
        flags.add('hold_score')
    if m.get('tokPerSec') is not None and m['speedProvenance']['status'] != 'Verified':
        flags.add('hold_speed')
    if m.get('modality') not in m.get('modalities', []):
        flags.add('modality_review')
    if not m.get('releaseDate'):
        flags.add('missing_release')
    hist = m.get('priceHistory') or []
    if any(not valid(h.get('sourceUrl')) for h in hist):
        flags.add('history_missing_url')
    if len(hist) < 2:
        flags.add('no_trend')
    for q in m.get('structuredRates') or []:
        if not num(q.get('amountUsd')) or not q.get('unit') or q.get('currency') != 'USD' or not valid(q.get('sourceUrl')):
            flags.add('structured_rate_review')
    endpoints = m.get('hostingEndpoints') or []
    for e in endpoints:
        if e.get('evidenceStatus') == 'Verified' and not valid(e.get('sourceUrl')):
            flags.add('endpoint_missing_url')
        if e.get('providerType') == 'Official API' and urlparse(e.get('sourceUrl') or '').hostname in ('openrouter.ai', 'models.dev'):
            flags.add('secondary_for_direct')
        if e.get('providerType') == 'Official API' and compare(m, [e.get(k) for k in prices]).startswith('diff'):
            flags.add('official_vs_base')
    # Match named providers, never a generic "latest" or a gateway slug stripped of its host.
    aliases = {'OpenAI':['openai'], 'Anthropic':['anthropic'], 'Google':['google'], 'Alibaba':['qwen'],
               'Z.ai':['z-ai'], 'Mistral':['mistralai'], 'Mistral AI':['mistralai'], 'DeepSeek':['deepseek'],
               'Meta':['meta','meta-llama'], 'xAI':['x-ai'], 'Moonshot AI':['moonshotai'], 'Liquid AI':['liquid'],
               'Independent / Stealth':['openrouter', 'perplexity', 'morph', 'fireworks'],
               'Stealth':['openrouter', 'perplexity', 'morph', 'fireworks']}
    host = aliases.get(m['provider'], [norm(m['provider'])])
    candidates = [t for t in routers if t['id'].split('/')[0] in host and
                  slug in (norm(t['id']), norm(t['id'].split('/')[-1]))]
    row = dict(slug=slug, provider=m['provider'], modality=m['modality'], status=m['lifecycleStatus'],
               priceSource=m['pricingProvenance'].get('sourceUrl'), unit=m['pricingUnit'],
               input=m.get(prices[0]), output=m.get(prices[1]), cached=m.get(prices[2]),
               benchmark=m['benchmarkProvenance']['status'], speed=m['speedProvenance']['status'],
               endpoints=len(endpoints), history=len(hist), structured=len(m.get('structuredRates') or []),
               routerID='', routerPrices='', routerDelta='', routerContext='', routerMax='', routerSignals='',
               gatewayPath='', gatewayBlob='', gatewayDelta='', gatewayPrices='', liteKey='', liteDelta='')
    if len(candidates) == 1:
        t = candidates[0]
        rates = [per_million(t['pricing'].get(k)) for k in ('prompt','completion','input_cache_read')]
        ep = next((e for e in endpoints if e.get('host') == 'OpenRouter'), None)
        signals = []
        for cap, param in [('toolCall','tools'), ('structuredOutput','structured_outputs')]:
            if param in (t.get('supported_parameters') or []) and not m['capabilities'].get(cap):
                signals.append(cap)
        if 'image' in t['architecture']['input_modalities'] and not m['capabilities'].get('vision'):
            signals.append('vision')
        row.update(routerID=t['id'], routerPrices=json.dumps(rates), routerContext=t['context_length'],
                   routerMax=t['top_provider'].get('max_completion_tokens'), routerSignals=' '.join(signals),
                   routerDelta=compare(ep, rates) if ep and m['pricingUnit']=='per_1m_tokens' else 'no comparable endpoint')
    if slug in gateway:
        g = gateway[slug]
        assert norm(g['path'][10:-5].replace('/models/', '/')) == slug
        c = tomllib.loads(g['content']).get('cost', {}).get('text', {})
        rates = [c.get(k, {}).get('price') for k in ('input', 'output')]
        row.update(gatewayPath=g['path'], gatewayBlob=g['sha'], gatewayDelta=compare(m, rates), gatewayPrices=json.dumps(rates))
    keys_lite = [k for k in lite if '/' not in k and norm(k)==slug and m['pricingUnit']=='per_1m_tokens']
    if len(keys_lite) == 1:
        key = keys_lite[0]
        rates = [per_million(lite[key].get(k)) for k in ('input_cost_per_token','output_cost_per_token','cache_read_input_token_cost')]
        row.update(liteKey=key, liteDelta=compare(m, rates))
    row['flags'] = ' '.join(sorted(flags))
    rows.append(row)

with open(args.out, 'w', newline='', encoding='utf8') as out:
    writer = csv.DictWriter(out, fieldnames=rows[0], lineterminator='\n')
    writer.writeheader()
    writer.writerows(rows)
print('Rows', len(rows), 'external candidates', sum(bool(r['routerID'] or r['gatewayPath'] or r['liteKey']) for r in rows))
for key in ['routerDelta','gatewayDelta','liteDelta']:
    print(key, collections.Counter(r[key].split(' ')[0] for r in rows))
print(collections.Counter(f.split(':')[0] for r in rows for f in r['flags'].split()))
