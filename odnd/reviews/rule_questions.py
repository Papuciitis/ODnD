"""Resolve review-only author questions against current compendium entries."""
from odnd.catalog.rule_identities import encoded, entry_id, entry_lookup
from odnd.character.character_automation import selector


def resolve_rule_questions(sections):
    references = entry_lookup(sections)
    for card in sections['geomancy-review']['entries']:
        details = card['details']
        if details.get('review_kind') != 'rule-question':
            continue
        label = f"{card['source']}: {card['name']}"
        questions = details.get('review_questions')
        if (not isinstance(questions, list) or not questions
                or any(not isinstance(question, str) or not question.strip() for question in questions)):
            raise ValueError(f'{label}.review_questions: expected nonempty text questions')
        target = details.get('review_target')
        try:
            coordinate = selector({'entry': target}, label + '.review_target')['entry']
        except (ValueError, KeyError, TypeError) as exc:
            raise ValueError(f'{label}.review_target: invalid current rule target') from exc
        if (not coordinate[2] or any(part != part.strip() for part in coordinate)):
            raise ValueError(f'{label}.review_target: expected trimmed coordinates and a nonempty ID or name')
        match = references.get(encoded(coordinate))
        if coordinate[0] not in sections or coordinate[0] == 'geomancy-review':
            raise ValueError(f'{label}.review_target: expected a current rule collection')
        details.pop('review_target')
        details['review_status'] = 'needs-design'
        details.setdefault('review_decision', 'These questions need an author decision. Current rules remain unchanged.')
        if match is None:
            # Questions are editorial evidence. Removing their rule must not
            # restore it or prevent otherwise valid human edits from publishing.
            section = coordinate[0]
            details['review_target_missing'] = True
            details['review_origin'] = {
                'section': section, 'entry': card['name'],
                'group': '' if coordinate[1] == 'id' else coordinate[1],
                'entryId': encoded(coordinate), 'source': '',
                'collection': sections[section]['title'],
            }
            continue
        section, owner = match
        if section == 'spells' and 'summons' not in details and owner['details'].get('summons'):
            # Reuse the resolved links so review pages can load the same creature cards.
            details['summons'] = [dict(link) for link in owner['details']['summons']]
            if owner['details'].get('summon_label'):
                details['summon_label'] = owner['details']['summon_label']
        details['review_origin'] = {
            'section': section, 'entry': owner['name'], 'group': owner.get('group', ''),
            'entryId': entry_id(section, owner), 'source': owner['source'],
            'collection': sections[section]['title'],
        }
