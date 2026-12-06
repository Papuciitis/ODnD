"""Restore printed ancestry descriptions from separate name/rules source fields."""
from odnd.character.character_automation import items, obj, text


def prepare(details, where):
    def restore(fields, location):
        if 'rules' not in fields:
            return
        if 'description' in fields:
            raise ValueError(f'{location}: use rules without a second description')
        rule = text(fields['rules'], location + '.rules')
        restored = {('description' if key == 'rules' else key): (rule if key == 'rules' else value)
                    for key, value in fields.items()}
        fields.clear()
        fields.update(restored)

    restore(details, where)
    for trait in items(details.get('traits', []), where + '.traits'):
        obj(trait, where + '.traits')
        restore(trait, where + ' / ' + str(trait.get('name', 'trait')))
