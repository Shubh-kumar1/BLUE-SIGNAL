"""Bounded LangGraph workflow. No model has write or verification tools."""
from functools import lru_cache
import logging
import re
from typing import TypedDict


from app import semantic
from app.database import SessionLocal
from app.models.post import Post
from app.models.report import Report
from app.services.server_scores import score_report

logger = logging.getLogger(__name__)
RESCUE = re.compile(
    r'\b(?:trapped|stranded|drowning|rescue|sos|marooned|bachao|phanse|fase|fas[ae] hue)\b'
    r'|फंस|फँस|बचाओ|डूब रहे|बचाव', re.I)
FLOOD = {'text': 'flooding or rising water', 'photo': 'a flooded street or submerged buildings'}


class State(TypedDict, total=False):
    report_id: int
    scored: bool
    indexed: bool
    check: str
    matches: list[int]
    rescue: bool
    saved: bool


def decision(state, scores):
    reasons = []
    if state.get('rescue'):
        reasons.append('Possible rescue request')
    signals = [kind for kind, label in FLOOD.items() if scores.get(kind, {}).get('label') == label]
    if signals:
        reasons.append('Flood signal from ' + ' and '.join(signals))
    if state.get('matches'):
        reasons.append('Possible duplicate · compare reports')
    if not state['scored']:
        reasons.append('Analysis incomplete')
    if state['check'] != 'ready':
        reasons.append('Duplicate check: ' + state['check'])
    priority = 'First' if state.get('rescue') else (
        'Soon' if signals or state.get('matches') or not state['scored'] or state['check'] != 'ready' else 'Standard')
    return dict(version=1, priority=priority, reasons=reasons or ['Routine human review'],
                duplicates=state.get('matches', []), check=state['check'])


def initial_triage(title, description):
    # A previous report may still occupy the only inference slot.
    if RESCUE.search(f'{title} {description}'):
        return decision(dict(rescue=True, scored=False, check='pending'), {})
    return None


def build_graph(screen, analyze, index, compare, save):
    from langgraph.graph import StateGraph, START, END
    graph = StateGraph(State)
    for name, fn in [('screen', screen), ('analyze', analyze), ('index', index),
                     ('compare', compare), ('prioritize', save)]:
        graph.add_node(name, fn)
    graph.add_edge(START, 'screen')
    graph.add_edge('screen', 'analyze')
    graph.add_edge('analyze', 'index')
    graph.add_conditional_edges('index', lambda s: 'compare' if s['indexed'] else 'prioritize',
                                ['compare', 'prioritize'])
    graph.add_edge('compare', 'prioritize')
    graph.add_edge('prioritize', END)
    return graph.compile()


def persist(report_id, value, notify):
    with SessionLocal() as db:
        row = db.get(Report, report_id, with_for_update=True)
        if row is None:
            return False
        scores = row.browser_analysis or {}
        result = decision(value, scores)
        if scores.get('triage') != result:
            row.browser_analysis = {**scores, 'triage': result}
            notify(db)
            db.commit()
        return True


@lru_cache(maxsize=2)
def workflow(notify):
    def screen(s):
        with SessionLocal() as db:
            row = db.get(Report, s['report_id'])
            post = db.get(Post, row.post_id) if row else None
            cue = bool(post and RESCUE.search(f'{post.title} {post.description}'))
            previous = (row.browser_analysis or {}).get('triage') if row else None
        # Surface time-sensitive wording before the cold model downloads.
        if cue and not previous:
            persist(s['report_id'], dict(rescue=True, scored=False, check='pending'), notify)
        return {'rescue': cue}

    def analyze(s):
        try:
            return {'scored': score_report(s['report_id'], notify)}
        except Exception:
            logger.warning('Scoring unavailable for report %s', s['report_id'])
            return {'scored': False}

    def index(s):
        if not semantic.enabled():
            return {'indexed': False, 'check': 'disabled'}
        try:
            if semantic.index_report(s['report_id']):
                return {'indexed': True}
        except Exception:
            logger.warning('Index unavailable for report %s', s['report_id'])
        return {'indexed': False, 'check': 'unavailable'}

    def compare(s):
        try:
            result = semantic.duplicates(s['report_id'])
            return {'check': result['state'], 'matches': [r['id'] for r in result['matches']]}
        except Exception:
            logger.warning('Comparison unavailable for report %s', s['report_id'])
            return {'check': 'unavailable', 'matches': []}

    def save(s):
        return {'saved': persist(s['report_id'], s, notify)}

    return build_graph(screen, analyze, index, compare, save)


def run_triage(report_id, notify):
    from langsmith import tracing_context
    with tracing_context(enabled=False):
        final = workflow(notify).invoke({'report_id': report_id})
    return final['saved'] and final['scored'] and final['check'] in ('ready', 'missing location', 'disabled')
