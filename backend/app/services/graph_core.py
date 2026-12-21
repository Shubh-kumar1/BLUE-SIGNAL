"""Shared routing and priorities for the Neon and Render workers."""
import re
from typing import TypedDict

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
