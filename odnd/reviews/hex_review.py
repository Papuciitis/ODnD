"""Derive review-only spell proposals and current hex-system dependencies."""

from copy import deepcopy
import re

from odnd.reviews.geomancy_review import validate_conversion


HEX = re.compile(r"\bhex(?:es)?\b", re.I)
RULE_FIELDS = {'body', 'rules', 'description', 'desc', 'effect'}
SKIP = {'automation', 'option_automation', 'automation_rules', 'class_mechanics',
        'hex_grants', 'spell_review', 'source_notes', 'source_naming', 'original_5e',
        'reference', 'notes', 'draft_note', 'review', 'conversion_notes',
        'replacement_sources', 'spell_references'}


def uses_hex(text):
    # Independent class resources, ordinary cantrip techniques, curse verbs and
    # bare archetype names are not grants of the retired global tier system.
    # Keep the broad fallback for legacy grants, upgrades and interactions.
    text = re.sub(r'\bhex\s+(?:die|dice)\b|\bhex\s+(?:casting\s+)?cantrips?\b|\bhex\s+casting\b', '', text, flags=re.I)
    text = re.sub(r'\bto\s+hex(?=\s+(?:a|an|one|the|that)\s+(?:creature|target)\b)', 'to curse', text, flags=re.I)
    text = re.sub(r'(?m)^\s*\*\s+Hex(?:\s+[A-Z][a-z]+)+\s*$', '', text)
    # A weapon's proper name and an explicit exclusion do not grant hex magic.
    text = re.sub(r'\bHex Dagger\b', '', text, flags=re.I)
    text = re.sub(r'\bhex maneuver\b|\bPersonal hex\b|\bHex casting(?=\s*-\s*You may downcast)', '', text, flags=re.I)
    if re.search(r'not an ancestry cantrip or player hex', text, re.I):
        return False
    return bool(HEX.search(text))


def rule_blocks(value, path=(), title=''):
    """Walk printed rules, including keyed ancestry options, without technical notes."""
    if isinstance(value, dict):
        title = value.get('heading', value.get('name', title))
        if isinstance(value.get('columns'), list) and isinstance(value.get('rows'), list):
            text = '\n'.join(' | '.join(map(str, row)) for row in [value['columns'], *value['rows']])
            yield title, text, path
            return
        for key, child in value.items():
            if key in SKIP or key.startswith(('source_', 'review_')):
                continue
            if key in RULE_FIELDS and isinstance(child, str):
                yield title, child, path + (key,)
            elif isinstance(child, (dict, list)):
                yield from rule_blocks(child, path + (key,), title if key in {
                    'sections', 'traits', 'actions', 'reactions', 'bonus_actions', 'minitrait_list'
                } or key in RULE_FIELDS else key)
            elif isinstance(child, str) and key not in RULE_FIELDS and HEX.search(child) and key not in {
                'name', 'heading', 'id', 'group', 'types', 'class', 'subclass'
            }:
                yield key, child, path + (key,)
    elif isinstance(value, list):
        for index, child in enumerate(value):
            if isinstance(child, str):
                yield title, child, path + (index,)
            else:
                yield from rule_blocks(child, path + (index,), title)


def candidates(details, owner):
    """Keep a whole feature's context; separate its named option bullets for decisions."""
    blocks = list(rule_blocks(details, title=owner))
    dependent_titles = {title for title, text, _ in blocks if uses_hex(text)}
    for title, text, path in blocks:
        direct = uses_hex(text)
        indirect = any(name != title and len(name) > 3 and name.casefold() in text.casefold()
                       for name in dependent_titles)
        if not direct and not indirect:
            continue
        bullets = list(re.finditer(r'(?m)^\s*\*\s+([^\n]+)', text))
        options = []
        for index, bullet in enumerate(bullets):
            end = bullets[index + 1].start() if index + 1 < len(bullets) else len(text)
            content = text[bullet.start():end].strip()
            if uses_hex(content):
                option = re.split(r'\s+[-–—]\s+|:\s+', bullet.group(1), maxsplit=1)[0].strip()
                if len(option) > 85:
                    option = f'Option {index + 1}'
                options.append((f'{title} / {option}', content, path))
        # A feature-level grant or resource rule must not disappear behind its options.
        intro = text[:bullets[0].start()].strip() if bullets else text
        trailing_rule = bool(re.search(r'(?m)^\w[^\n]*\bhex(?:es)?\b', text, re.I))
        if options and not HEX.search(intro) and not trailing_rule:
            for label, content, option_path in options:
                yield label, (intro + '\n\n' + content).strip(), option_path, text
        else:
            yield title, text, path, text


def origin(section, entry, feature):
    return {'section': section, 'entry': entry['name'], 'group': entry['group'],
            'source': entry['source'], 'feature': feature}


def dependency_questions(text):
    questions = [
        'Keep, rewrite, replace, or delete this ability when the separate hex system is retired?',
    ]
    if re.search(r'learn|gain|know|grant|extra trait|choose', text, re.I):
        questions.append('If retained, which reviewed spells or cantrips replace its grants, at what levels, and with which casting ability and resource?')
    if re.search(r'upgrad|minor|major|greater', text, re.I):
        questions.append('Replace tier requirements and hex upgrades with named spell access, cantrip upgrades, or spell-slot scaling; specify the new limits.')
    if re.search(r'cooldown|hex dice|hex die|rest di|fatigue|sacrific', text, re.I):
        questions.append('Which costs, cooldowns, dice pools, refresh rules and sacrifice benefits survive after spells use their own casting rules?')
    questions.append('Check its level, action economy and interactions with the replacement spells before approving any change. Original rules remain in force during review.')
    return questions


def apply_hex_review(sections):
    """Append derived review cards; original entries keep their names and mechanics."""
    queue = sections['geomancy-review']['entries']
    used = {(entry['group'], entry['name']) for entry in queue}
    for section, collection in sections.items():
        if section in {'geomancy-review', 'design-notes', 'ability-archive'}:
            continue
        for entry in collection['entries']:
            details = entry['details']
            if not isinstance(details, dict):
                continue
            proposal = details.pop('spell_review', None)
            if details.get('hex_tier'):
                if proposal is None:
                    continue  # Synthetic spell fixtures need not author a proposal.
                if not isinstance(proposal, dict) or set(proposal) != {'conversion', 'decision', 'questions'}:
                    raise ValueError(f"{entry['source']}: {entry['name']}: spell_review requires conversion, decision and questions")
                validate_conversion(proposal['conversion'], entry['name'])
                if not isinstance(proposal['decision'], str) or not proposal['decision'].strip():
                    raise ValueError(f"{entry['name']}: spell_review.decision requires text")
                if not isinstance(proposal['questions'], list) or not proposal['questions'] or any(
                        not isinstance(question, str) or not question.strip() for question in proposal['questions']):
                    raise ValueError(f"{entry['name']}: spell_review.questions requires nonempty text questions")
                card_details = deepcopy(details)
                card_details.update(review_kind='hex-conversion', review_status='draft',
                                    review_origin=origin(section, entry, entry['name']),
                                    review_decision=proposal['decision'],
                                    review_conversion=deepcopy(proposal['conversion']),
                                    review_questions=deepcopy(proposal['questions']))
                cards = [(entry['name'], 'Hex spell drafts', card_details)]
            else:
                # Ordinary curse spells and a magic item's exclusion clause are not
                # consumers of the retired system. Its shared casting rule is.
                if section == 'spells' and entry['group'] != 'Magic rules':
                    continue
                cards = []
                for label, text, path, full_text in candidates(details, entry['name']):
                    if section == 'magic-items' and re.search(r'does not .*allow.*\bhex\b', text, re.I):
                        continue
                    name = entry['name'] if label == entry['name'] else f"{entry['name']} — {label}"
                    body = {'description': text, 'review_kind': 'hex-dependency', 'review_status': 'needs-design',
                            'review_origin': origin(section, entry, label),
                            'review_decision': 'Hex-system dependency. No change or deletion has been approved. Review the original ability and choose its replacement or removal.',
                            'review_questions': dependency_questions(text)}
                    # Retain the review identity even after a grant has been rewritten.
                    _, separator, option = label.rpartition(' / ')
                    if separator and HEX.search(option) and not HEX.search(text.replace(option, '', 1)):
                        body['review_decision'] = 'Only the option name mentions hexes. Check the current wording.'
                        body['review_questions'] = ['Does this option work as written without the separate hex system?']
                    if full_text != text:
                        body['review_reference'] = {'title': 'Complete original feature',
                            'source_ref': f"{entry['source']} / {entry['name']} / {label.split(' / ')[0]}",
                            'blocks': [{'title': label.split(' / ')[0], 'text': full_text}]}
                    cards.append((name, 'Hex-dependent abilities', body))
            links = []
            for name, group, body in cards:
                base, count = name, 1
                while (group, name) in used:
                    count += 1
                    name = f'{base} ({count})'
                used.add((group, name))
                queue.append({'name': name, 'group': group, 'source': entry['source'], 'details': body})
                links.append({'section': 'geomancy-review', 'entry': name, 'group': group,
                              'feature': body['review_origin']['feature']})
            if links:
                entry['hex_review_links'] = links
