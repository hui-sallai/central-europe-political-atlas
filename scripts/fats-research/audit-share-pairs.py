"""Offline research-stage pair and population audit. No canonical or public writer.

Rebuild the bounded candidate first. Run this script to verify the committed compact
receipts and materialize the complete audit CSVs under .tmp-fats/share-audit/.
Use --record-review only to propose revised research receipts. Sources stay intact.
"""
import argparse
import csv
import hashlib
import json
import re
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path
from typing import NamedTuple

ROOT = Path(__file__).resolve().parents[2]
DOSSIER = ROOT / 'docs/research-fats'
RAW = DOSSIER / 'raw'
RESULTS = DOSSIER / 'results'
REVIEW = DOSSIER / 'verification'
OUTPUT = ROOT / '.tmp-fats/share-audit'
CANDIDATE = ROOT / '.tmp-fats/candidate/fats_observations.json'
CORE = {
    'ifats_ebs': ('ENT_NR', 'EMP_NR', 'AV_MEUR', 'NETTUR_MEUR'),
    'ifats_fats': ('V11110', 'V16110', 'V12150', 'V12110'),
    'ifats_pre2008': ('V11110', 'V16110', 'V12150', 'V12110'),
}
AGGREGATES = {
    'ifats_ebs': ('activ_aggregate',), 'ifats_fats': ('g1a08_totals_a', 'g1a08_totals_b'),
    'ifats_pre2008': ('g1a03_aggregate',),
}
SBS = {'ifats_ebs': 'sbs_ebs_totals', 'ifats_fats': 'sbs_hist_totals'}
FOREIGN = {'ifats_ebs': 'WRL_REST', 'ifats_fats': 'WRL_X_REP', 'ifats_pre2008': 'WRL_X_REP'}
# Individual economies present in the proposed partner slices, checked against their archived
# Eurostat category labels. Unknown codes never become individual countries by default.
ECONOMIES = set('AE AT AU BA BE BG BM BR CA CH CN_X_HK CY CZ DE DK EL ES FI FR HK HR HU IE IL IN IT JE JP KR KY KZ LI LT LU MK MT MX NL NO PL RO RS RU SE SG SI SK TR UA UK US VG ZA'.split())
AGGREGATE_CONTROLS = set('AFR AME ASI CONTROL DOM ESC_UCI EUR EXT_EU27_2007 EXT_EU27_2007_NAL EXT_EU27_2020 EXT_EU28 EXT_EU_NAL INT_EU INT_EU27_2007 INT_EU27_2020 INT_EU28 OCE_PLR OFFSHO WORLD WRL_REST WRL_X_REP'.split())
CANDIDATE_HASH = '3cd4b256ac3e45b8d05aa5fe9002927713277b08d8efdf27501e27e682845e1a'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


class Key(NamedTuple):
    query: str
    geo: str
    period: str
    nace: str
    variable: str
    controller: str

    @property
    def id(self):
        return ':'.join(self)


class Cell(NamedTuple):
    value: object
    flag: str


def number(cell):
    return cell.value if cell and cell.value is not None else None


def flags(cell):
    return cell.flag if cell else ''


def status(cell):
    if cell is None:
        return 'absent_in_response'
    if 'C' in flags(cell):
        return 'confidential'
    return 'unavailable_flagged' if number(cell) is None else 'published'


def share(num, den):
    n, d = number(num), number(den)
    if n is None or d is None or d <= 0:
        return None
    return Decimal(n) * 100 / Decimal(d)


def csv_number(value):
    return Decimal(value) if value else None


def per_csv(calculated, displayed):
    if calculated is None:
        return displayed == ''
    return displayed != '' and abs(calculated - Decimal(displayed)) <= Decimal('0.0050000001')


def read_rows(name):
    with (RESULTS / (name + '.csv')).open(newline='') as f:
        return list(csv.DictReader(f))


def sparse(series):
    if isinstance(series, list):
        return {i: x for i, x in enumerate(series) if x is not None}
    return {int(k): v for k, v in series.items()}


class Archive:
    def __init__(self):
        self.queries = json.loads((RAW / 'manifest.json').read_bytes())['queries']
        self.rows = {}
        self.domains = {}
        self.sbs_codes = {}
        self.unit_labels = {}
        for q, meta in self.queries.items():
            path = ROOT / meta['raw_file']
            require(digest(path) == meta['sha256'], q + ': archive hash')
            d = json.loads(path.read_bytes(), parse_float=Decimal)
            require(d['updated'] == meta['updated'] and d['source'] == 'ESTAT', q + ': release vintage or source')
            axes = []
            for axis, length in zip(d['id'], d['size'], strict=True):
                index = d['dimension'][axis]['category']['index']
                codes = list(index) if isinstance(index, list) else sorted(index, key=index.get)
                require(len(codes) == length, q + ': dimension length')
                axes.append(codes)
            domains = dict(zip(d['id'], axes, strict=True))
            require(domains['freq'] == ['A'], q + ': nonannual series')
            nace = 'nace_r2' if 'nace_r2' in domains else 'nace_r1'
            var = 'indic_sbs' if 'indic_sbs' in domains else 'indic_sb'
            self.unit_labels[q] = d['dimension'][var]['category']['label']
            self.domains[q] = {'nace': set(domains[nace]), 'var': set(domains[var]),
                               'ctrl': set(domains.get('c_ctrl', [])), 'geo': set(domains['geo']),
                               'time': set(domains['time'])}
            values, obsflags = sparse(d['value']), sparse(d.get('status', {}))
            rows = {}
            for pos in values.keys() | obsflags.keys():
                n = pos
                coords = []
                for codes in reversed(axes):
                    n, i = divmod(n, len(codes))
                    coords.append(codes[i])
                require(n == 0, q + ': coordinate out of bounds')
                dims = dict(zip(d['id'], reversed(coords), strict=True))
                key = Key(q, dims['geo'], dims['time'], dims[nace], dims[var], dims.get('c_ctrl', 'NA'))
                cell = Cell(values.get(pos), obsflags.get(pos) or '')
                require('C' not in cell.flag or cell.value is None, key.id + ': confidential value')
                require(key not in rows, key.id + ': duplicate identity')
                rows[key] = cell
            self.rows[q] = rows
        for layer, q in SBS.items():
            xml = ET.parse(RAW / ('constraint_' + self.queries[q]['table'] + '.xml'))
            self.sbs_codes[layer] = {v.text for v in xml.findall(".//{*}KeyValue[@id='nace_r2']/{*}Value")}
            require(self.domains[q]['nace'] <= self.sbs_codes[layer], q + ': unknown SBS sector')

    def canonical(self, layer, nace):
        queries = [q for q in AGGREGATES[layer] if nace in self.domains[q]['nace']]
        require(len(queries) == 1, f'No unique canonical slice for {layer}/{nace}')
        return queries[0]

    def get(self, key):
        return self.rows[key.query].get(key)


def get_candidate(archive):
    require(digest(CANDIDATE) == CANDIDATE_HASH, 'Candidate file differs from the proposed hash')
    d = json.loads(CANDIDATE.read_bytes(), parse_float=Decimal)
    keys = set()
    for row in d['rows']:
        fields = {c: d['dictionaries'][c][i] if c in d['dictionaries'] else i
                  for c, i in zip(d['columns'], row, strict=True)}
        key = Key(fields['query_id'], fields['geo'], fields['period'], fields['nace'],
                  fields['indicator_code'], fields['c_ctrl'] or 'NA')
        require(key not in keys and archive.get(key) == Cell(fields['value'], fields['obs_flag'] or ''), key.id)
        keys.add(key)
    return keys


def population(archive, key, layer):
    """Parent evidence is possible only for a code demonstrably absent from the SBS constraint."""
    if layer not in SBS:
        return 'research_reference_only', None, None, None
    sbs = SBS[layer]
    scope = 'exact'
    nace = key.nace
    if nace not in archive.sbs_codes[layer]:
        if not re.match(r'^[B-S]\d', nace) or nace[0] not in archive.sbs_codes[layer]:
            return 'no_matching_sbs_code', None, None, None
        scope, nace = 'parent', nace[0]
    if nace not in archive.domains[sbs]['nace']:
        return scope + '_not_acquired', None, None, None
    world = key._replace(query=archive.canonical(layer, nace), nace=nace, controller='WORLD')
    check = world._replace(query=sbs, controller='NA')
    w, s = archive.get(world), archive.get(check)
    if number(w) is None or number(s) is None:
        reason = status(w) if number(w) is None else status(s)
        return scope + '_' + reason, None, world, check
    if w.value <= 0 or s.value <= 0:
        return scope + '_nonpositive', None, world, check
    ratio = Decimal(w.value) / Decimal(s.value)
    if 'd' in flags(w) + flags(s):
        return scope + '_definition_flag', ratio, world, check
    # Compare exact decimal quantities before display rounding. This is an Atlas convention.
    match = abs(w.value - s.value) * 100 <= Decimal(s.value) * 2
    return scope + ('_match' if match else '_mismatch'), ratio, world, check


def classify(n, d, layer, pop):
    if share(n, d) is None:
        return 'unavailable'
    if layer not in SBS:
        return 'reference_only'
    if 'd' in flags(n) + flags(d):
        return 'definition_or_population_mismatch'
    if pop == 'exact_match':
        return 'strict'
    if pop == 'parent_match':
        return 'qualified_parent_only'
    if pop.endswith(('_definition_flag', '_mismatch')):
        return 'definition_or_population_mismatch'
    return 'population_unverified'


def history_link(previous, current):
    """A break on the current observation disconnects it from its predecessor."""
    if not previous or not current:
        return False
    return (previous['layer'] == current['layer'] and previous['geo'] == current['geo']
            and previous['nace'] == current['nace'] and previous['variable'] == current['variable']
            and int(current['year']) == int(previous['year']) + 1
            and previous['share_pct'] is not None and current['share_pct'] is not None
            and not ('b' in current['num_flag'] + current['den_flag']
                     or 'd' in previous['num_flag'] + previous['den_flag'] + current['num_flag'] + current['den_flag']))


def core_audit(a, candidate):
    rows = {}
    for layer, queries in AGGREGATES.items():
        for q in queries:
            pairs = {k._replace(controller=FOREIGN[layer]) for k in a.rows[q]
                     if k.variable in CORE[layer] and k.controller in (FOREIGN[layer], 'WORLD')}
            for k in sorted(pairs):
                dk = k._replace(controller='WORLD')
                n, d = a.get(k), a.get(dk)
                pop, ratio, pk, sk = population(a, k, layer)
                source_keys = [v for v in (k, dk, pk, sk) if v and a.get(v) is not None]
                if layer != 'ifats_pre2008':
                    require(all(v in candidate for v in source_keys), k.id + ': missing core or population evidence in candidate')
                pct = share(n, d)
                row = dict(layer=layer, table=a.queries[q]['table'], geo=k.geo, year=k.period, nace=k.nace,
                           variable=k.variable, unit='NR' if k.variable in ('ENT_NR','EMP_NR','V11110','V16110') else 'MIO_EUR',
                           numerator_id=k.id if n else '', denominator_id=dk.id if d else '',
                           numerator=number(n), denominator=number(d), num_flag=flags(n), den_flag=flags(d),
                           numerator_state=status(n), denominator_state=status(d), share_pct=pct,
                           population=pop, population_ratio=ratio, population_fats_id=pk.id if pk and a.get(pk) else '',
                           population_sbs_id=sk.id if sk and a.get(sk) else '', population_fats_flag=flags(a.get(pk)) if pk else '',
                           population_sbs_flag=flags(a.get(sk)) if sk else '', eligibility=classify(n,d,layer,pop),
                           original_recorded_eligible=None)
                require(a.unit_labels[q][k.variable].lower().endswith('number' if row['unit']=='NR' else 'million euro'), k.id + ': original unit')
                rows[layer,k.geo,k.period,k.nace,k.variable] = row
    for (l,g,y,n,i), row in rows.items():
        row['line_from_previous_year'] = history_link(rows.get((l,g,str(int(y)-1),n,i)), row)
    for original in read_rows('foreign_control_shares'):
        k = tuple(original[f] for f in ('layer','geo','period','nace','indicator'))
        row = rows[k]
        require(row['original_recorded_eligible'] is None, 'Duplicate report key')
        require(row['numerator_id']==original['numerator_id'] and row['denominator_id']==original['denominator_id']
                and row['num_flag']==original['foreign_flag'] and row['den_flag']==original['all_flag']
                and row['numerator']==csv_number(original['foreign_controlled'])
                and row['denominator']==csv_number(original['all_enterprises'])
                and per_csv(row['share_pct'],original['share_pct']), str(k) + ': original pair/flag/share mismatch')
        row['original_recorded_eligible'] = original['cross_country_eligible']=='true'
    return rows


def audit_controllers(a, candidate):
    rows = []
    for r in read_rows('controlling_economy_structure'):
        k = Key(*r['id'].split(':'))
        require((k.geo,k.period,k.nace,k.variable,k.controller)==tuple(r[f] for f in
                ('geo','period','nace','indicator','controlling_economy')), k.id + ': numerator identity')
        # Two non-overlapping slices of the same table are admissible only with identical publisher updates.
        denom_q = {'activ_controlling':'activ_aggregate', 'ctrl_detail':'ctrl_detail', 'g1b08_detail':'g1b08_detail'}[k.query]
        numerator_q, denominator_q = a.queries[k.query], a.queries[denom_q]
        require(numerator_q['table'] == denominator_q['table'] == r['table']
                and numerator_q['layer'] == denominator_q['layer'] == r['layer']
                and numerator_q['updated'] == denominator_q['updated'], k.id + ': table or vintage mismatch')
        if k.query != denom_q:
            require(a.domains[k.query]['ctrl'].isdisjoint(a.domains[denom_q]['ctrl']), 'overlapping controller slices')
        dk = k._replace(query=denom_q, controller=FOREIGN[r['layer']])
        n,d = a.get(k),a.get(dk)
        require(n and dk.id == r['denominator_id'] and d and a.unit_labels[k.query][k.variable] == a.unit_labels[denom_q][k.variable], k.id + ': denominator/units')
        require(per_csv(share(n,d),r['share_of_foreign_controlled_pct']) and flags(n)==r['flag']
                and number(n)==csv_number(r['value']) and number(d)==csv_number(r['foreign_controlled_total']), k.id + ': original controller share')
        rows.append(dict(numerator_id=k.id, denominator_id=dk.id, table=r['table'], layer=r['layer'],
                         variable=k.variable, unit='NR' if k.variable in ('EMP_NR','V16110') else 'MIO_EUR',
                         source_updated=numerator_q['updated'], numerator_accessed=numerator_q['retrieved_at'],
                         denominator_accessed=denominator_q['retrieved_at'], numerator=number(n), numerator_flag=flags(n),
                         denominator=number(d), denominator_flag=flags(d), share_pct=share(n,d),
                         available_in_candidate=k in candidate and dk in candidate))
    return rows


def bounded_controllers(a, candidate):
    rows = []
    for k in sorted(candidate):
        layer = a.queries[k.query]['layer']
        if k.query not in ('activ_controlling', 'ctrl_detail', 'g1b08_detail', 'g1a08_controlling_a', 'g1a08_controlling_b'):
            continue
        if k.controller in AGGREGATE_CONTROLS:
            continue
        require(k.controller in ECONOMIES, k.id + ': unreviewed controlling-economy code')
        require(k.variable in ('EMP_NR','AV_MEUR','V16110','V12150'), k.id + ': unreviewed controller variable')
        denom_query = k.query if k.query in ('ctrl_detail','g1b08_detail') else a.canonical(layer,k.nace)
        dk = k._replace(query=denom_query,controller=FOREIGN[layer])
        mq, md = a.queries[k.query],a.queries[dk.query]
        require(mq['table']==md['table'] and mq['updated']==md['updated'] and mq['layer']==md['layer'], k.id + ': source mismatch')
        if k.query != dk.query:
            require(a.domains[k.query]['ctrl'].isdisjoint(a.domains[dk.query]['ctrl']), k.id + ': overlapping slices')
        n,d = a.get(k),a.get(dk)
        require(d is None or dk in candidate, dk.id + ': denominator available only outside candidate')
        rows.append(dict(numerator_id=k.id,denominator_id=dk.id if d else '',table=mq['table'],
                         variable=k.variable,unit='NR' if k.variable in ('EMP_NR','V16110') else 'MIO_EUR',
                         numerator=number(n),denominator=number(d),numerator_flag=flags(n),denominator_flag=flags(d),
                         numerator_state=status(n),denominator_state=status(d),share_pct=share(n,d)))
    return rows


def published_egi(a, core, candidate):
    rows=[]
    for r in read_rows('egi_published_shares'):
        k=Key(*r['egi_id'].split(':'))
        var={'EMP_PC':'V16110','AV_PC':'V12150'}[k.variable]
        cell=a.get(k)
        require(k in candidate and number(cell)==csv_number(r['egi_published_pct']) and flags(cell)==r['egi_flag'],
                k.id+': EGI reference indicator')
        ref=core.get(('ifats_fats',k.geo,k.period,k.nace,var))
        pct=ref['share_pct'] if ref else None
        require(per_csv(pct,r['fats_g1a_08_share_pct']),k.id+': historical FATS share')
        rows.append(dict(egi_id=k.id,egi_source_flag=flags(cell),egi_published_pc=number(cell),
                         fats_numerator_id=ref['numerator_id'] if ref else '',
                         fats_denominator_id=ref['denominator_id'] if ref else '',fats_share_pct=pct,
                         difference_pp=pct-number(cell) if pct is not None and number(cell) is not None else None))
    return rows


def side_by_side(a, core, candidate):
    fdi_path = ROOT/'src/data/fdi/fdi_observations.json'
    require(digest(fdi_path)=='976a4b0b37b288500d056f088c23514d1ba2fc8037971d1a2135b47d0bb59f7c', 'FDI vintage')
    fdi = {r['id']:r for r in json.loads(fdi_path.read_bytes(),parse_float=Decimal)['records']}
    pair_rows = []
    for r in read_rows('counterpart_vs_controlling_economy'):
        year,geo,ctrl,layer=r['period'],r['geo'],r['economy'],r['fats_layer']
        ebs=layer=='ifats_ebs'
        k=Key('ctrl_detail' if ebs else 'g1b08_detail',geo,year,'B-S_X_O_S94' if ebs else 'B-N_S95_X_K',
              'EMP_NR' if ebs else 'V16110',ctrl)
        dk=k._replace(controller=FOREIGN[layer])
        n,d=a.get(k),a.get(dk)
        require(all(key in candidate for key in (k,dk) if a.get(key)), k.id+': unbounded counterpart input')
        require(per_csv(share(n,d),r['fats_employment_share_of_foreign_controlled_pct']), k.id+': FATS employment share')
        row=dict(geo=geo,year=year,economy=ctrl,fats_table=a.queries[k.query]['table'],fats_id=k.id if n else '',
                 fats_foreign_denominator_id=dk.id if d else '',fats_employment_share_pct=share(n,d))
        for basis,measure in [('IMM','immediate'),('ULT','ultimate')]:
            prefix=f'pos_partner:{geo}:{year}:{basis}:FDI:NI:TOTAL:DI__D__F:'
            nf,df=fdi.get(prefix+ctrl),fdi.get(prefix+'WRL_REST')
            pct=None
            if nf and df and nf['value'] is not None and df['value'] not in (0,None):
                pct=Decimal(nf['value'])*100/Decimal(df['value'])
            require(per_csv(pct,r['fdi_'+measure+'_share_of_inward_position_pct']),prefix+ctrl+': FDI partner share')
            row[measure+'_fdi_id']=nf['id'] if nf else ''
            row[measure+'_fdi_denominator_id']=df['id'] if df else ''
            row[measure+'_fdi_position_share_pct']=pct
        pair_rows.append(row)
    for r in read_rows('fdi_fats_side_by_side'):
        y,g,l,i=r['period'],r['geo'],r['fats_layer'],r['fats_total_code']
        for ind,nace,col in [(CORE[l][1],i,'fats_foreign_employment_share_pct'),(CORE[l][2],i,'fats_foreign_value_added_share_pct'),
                             (CORE[l][2],'C','fats_foreign_manufacturing_value_added_share_pct')]:
            cell=core.get((l,g,y,nace,ind))
            require(per_csv(cell['share_pct'] if cell else None,r[col]),str((g,y,col)))
        for scope,col in [('TOTAL','fdi_inward_position_pct_gdp'),('NSPE','fdi_inward_position_excl_spe_pct_gdp')]:
            item=fdi.get(f'indicators:{g}:{y}:{scope}:SGDP:DI__D__F:WRL_REST')
            val=item['value'] if item else None
            require(val==(Decimal(r[col]) if r[col] else None),str((g,y,col)))
    return pair_rows


def different_tables(a):
    """Reproduce the original reported tolerance and count smaller value differences separately."""
    rows=[]
    repeats=Counter()
    for q,others in [('g1b08_detail', ['g1a08_totals_a','g1a08_totals_b','g1a08_groups','g1a08_controlling_a','g1a08_controlling_b']),
                     ('ctrl_detail',['activ_aggregate','activ_controlling'])]:
        for k,c in a.rows[q].items():
            counterparts=[(other,a.get(k._replace(query=other))) for other in others]
            matches=[(other,x) for other,x in counterparts if x]
            require(len(matches)<=1,k.id+': ambiguous peer table slice')
            if not matches:
                continue
            other,x=matches[0]
            if c.value is None or x.value is None:
                continue
            difference=abs(c.value-x.value)
            threshold=max(Decimal('0.5'),abs(Decimal(c.value))*Decimal('0.000000001'))
            repeats[q,'paired_values']+=1
            if difference:
                repeats[q,'unequal_exact']+=1
                rows.append(dict(above_original_tolerance=difference>threshold,absolute_difference=difference,
                                     detail_id=k.id,detail_value=c.value,detail_flag=c.flag,
                                     aggregate_table_id=k._replace(query=other).id,aggregate_table_value=x.value,
                                     aggregate_table_flag=x.flag,detail_updated=a.queries[q]['updated'],
                                     aggregate_table_updated=a.queries[other]['updated']))
    return sorted(rows, key=lambda row: row['detail_id']), {'/'.join(k): v for k,v in sorted(repeats.items())}


def common_periods(index, series, countries):
    if not countries or len(set(countries)) != len(countries):
        raise ValueError('Specify distinct reporting countries')
    periods=sorted(set().union(*(index.get((series,g),{}) for g in countries)))
    result={'published':[], 'strict':[], 'qualified_parent_only':[]}
    for y in periods:
        rows=[index.get((series,g),{}).get(y) for g in countries]
        if any(r is None or r['share_pct'] is None for r in rows):
            continue
        result['published'].append(y)
        levels={r['eligibility'] for r in rows}
        if levels=={'strict'}:
            result['strict'].append(y)
        elif levels <= {'strict','qualified_parent_only'}:
            result['qualified_parent_only'].append(y)
    return result


def write_csv(path,rows):
    with path.open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator='\n')
        w.writeheader()
        w.writerows(rows)


def compact_receipt(name, data, record):
    content=json.dumps(data,indent=2,ensure_ascii=False,sort_keys=True)+'\n'
    path=REVIEW/name
    if record:
        path.write_text(content)
    else:
        require(path.read_text()==content,name+': independent reproduction differs')


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--record-review',action='store_true')
    args=p.parse_args()
    a=Archive()
    candidate=get_candidate(a)
    core=core_audit(a,candidate)
    controller=audit_controllers(a,candidate)
    bounded=bounded_controllers(a,candidate)
    side=side_by_side(a,core,candidate)
    egi=published_egi(a,core,candidate)
    differences, repeats=different_tables(a)
    require(sum(r['above_original_tolerance'] for r in differences)==13, 'Unexpected count above original cross-table tolerance')
    groups=json.loads((RESULTS/'common_periods.json').read_bytes())
    index=defaultdict(dict)
    for (l,g,y,n,i),r in core.items():
        index[(l,n,i),g][y]=r
    series=sorted({s for s,g in index})
    by_group=[]
    changed_groups=0
    for s in series:
        for group,countries in groups['groups'].items():
            periods=common_periods(index,s,countries)
            orig=groups['series'].get('|'.join(s),{}).get(group)
            if orig:
                require(orig['published_common']==periods['published'],str(s)+': reported publication years')
                changed_groups+=orig['eligible_common']!=periods['strict']
            by_group.append(dict(series='|'.join(s),group=group,**{k:' '.join(v) for k,v in periods.items()}))
    examples={}
    for s in [('ifats_ebs','B-S_X_O_S94','EMP_NR'),('ifats_fats','B-N_S95_X_K','V16110'),('ifats_ebs','C29_C30','EMP_NR')]:
        examples['|'.join(s)]={g:common_periods(index,s,m) for g,m in
             {'all_ten':groups['groups']['all_ten'],'EU8':groups['groups']['eu_eight_excluding_poland'],
              'V4':groups['groups']['visegrad_four'],'HU_CZ':['HU','CZ'], 'HU_RO_RS':['HU','RO','RS']}.items()}
    poland=[]
    for year in range(2008,2025):
        s=(('ifats_fats','B-N_S95_X_K','V16110') if year<2021 else ('ifats_ebs','B-S_X_O_S94','EMP_NR'))
        r=index[s,'PL'][str(year)]
        row={k:v for k,v in r.items() if k not in ('original_recorded_eligible','unit')}
        if row['population_sbs_id']:
            row['sbs_total']=number(a.get(Key(*row['population_sbs_id'].split(':'))))
        for q,var in [('egi_employment','EMP_PC'),('egi_value_added','AV_PC')]:
            k=Key(q,'PL',str(year),'B-N_S95_X_K',var,'NA')
            c=a.get(k)
            row[var+'_id']=k.id if c else ''
            row[var+'_published']=number(c)
            row[var+'_flag']=flags(c)
            row[var+'_historical_fats_pct']=(index[(s[0],s[1],'V16110' if var=='EMP_PC' else 'V12150'),'PL'][str(year)]['share_pct'] if year<=2020 else None)
        poland.append(row)
    OUTPUT.mkdir(parents=True,exist_ok=True)
    csv_outputs={'core-pairs.csv':[core[k] for k in sorted(core)],'controller-pairs.csv':controller,
                 'egi-official-reference.csv':egi,'all-candidate-controller-pairs.csv':bounded,'fdi-fats-counterparts.csv':side,'common-periods.csv':by_group,'poland-populations.csv':poland,'published-table-differences.csv':differences}
    for f,rows in csv_outputs.items():
        write_csv(OUTPUT/f,rows)
    for filename in ('poland-populations.csv','published-table-differences.csv'):
        dest=REVIEW/filename
        if args.record_review:
            dest.write_bytes((OUTPUT/filename).read_bytes())
        require(digest(dest)==digest(OUTPUT/filename),filename+': independent reproduction differs')
    tracked=[r for r in core.values() if r['original_recorded_eligible'] is not None]
    correction=Counter(r['eligibility'] for r in tracked if r['original_recorded_eligible'] and r['eligibility']!='strict')
    summary=dict(policy='proposed_for_review',candidate_sha256=CANDIDATE_HASH,
                 raw_manifest_sha256=digest(RAW/'manifest.json'),original_share_rows=len(tracked),
                 original_shares_computed=sum(r['share_pct'] is not None for r in tracked),
                 original_strict_to_other=dict(correction),original_group_strict_lists_changed=changed_groups,
                 original_rows_reclassified_as_strict=sum(not r['original_recorded_eligible'] and r['eligibility']=='strict' for r in tracked),
                 audited_layers={l:dict(Counter(r['eligibility'] for r in core.values() if r['layer']==l)) for l in AGGREGATES},
                 original_controller_pair_rows=len(controller),bounded_controller_pairs=len(bounded),
                 bounded_controller_computed=sum(r['share_pct'] is not None for r in bounded),
                 fdi_counterpart_scope_rows=len(side),egi_reference_rows=len(egi),
                 original_controller_percentages=sum(r['share_pct'] is not None for r in controller),
                 original_controller_rows_without_candidate_pair=sum(not r['available_in_candidate'] for r in controller),
                 controller_queries=dict(Counter(r['numerator_id'].split(':')[0]+'/'+r['denominator_id'].split(':')[0] for r in controller)),
                 table_overlap=repeats,above_original_tolerance=sum(r['above_original_tolerance'] for r in differences),exact_published_table_differences=len(differences),
                 common_examples=examples,full_audit_files={f:{'rows':len(rows),'sha256':digest(OUTPUT/f)} for f,rows in csv_outputs.items()})
    compact_receipt('share-pair-audit.json',summary,args.record_review)
    print(json.dumps({k:v for k,v in summary.items() if k not in ('common_examples','full_audit_files')},indent=2))


if __name__=='__main__':
    main()
