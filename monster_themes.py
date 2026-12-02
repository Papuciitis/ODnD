"""Validate optional encounter labels authored with their monster statblocks."""


def validate_monster_themes(sections):
    for entry in sections['monsters']['entries']:
        details = entry['details']
        if 'encounter_theme' not in details:
            continue
        theme = details['encounter_theme']
        if not isinstance(theme, str) or not theme.strip():
            raise ValueError(f"{entry['source']}: {entry['name']}: encounter_theme must be nonempty text")
        details['encounter_theme'] = theme.strip()
