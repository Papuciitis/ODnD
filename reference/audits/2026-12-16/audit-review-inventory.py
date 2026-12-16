"""Read-only publication-checker probe using an isolated temporary source file."""
from copy import deepcopy
from pathlib import Path
import sys
import tempfile

root = next(parent for parent in Path(__file__).resolve().parents if (parent / 'FOR_AI.md').is_file())
sys.path.insert(0, str(root))
import yaml
from odnd.check_site import check_inventory
from odnd.reviews.geomancy_review import apply_geomancy_review
from odnd.reviews.review_feedback import apply_feedback


record = {
    'name': 'Rejected synthetic proposal', 'group': 'Synthetic proposals',
    'description': 'Original source evidence.',
    'review': {'status': 'rejected', 'decision': 'Do not publish this proposal.', 'author_response': 'No.'},
}
with tempfile.TemporaryDirectory(prefix='odnd-audit-review-inventory-') as temporary:
    project = Path(temporary)
    (project / 'data').mkdir()
    (project / 'data/review.yaml').write_text(yaml.safe_dump({'section': 'geomancy-review', 'entries': [record]}), encoding='utf-8')
    details = {key: deepcopy(value) for key, value in record.items() if key not in {'name', 'group'}}
    sections = {
        'spells': {'key': 'spells', 'entries': []},
        'geomancy-review': {'key': 'geomancy-review', 'entries': [{
            'name': record['name'], 'group': record['group'], 'source': 'review.yaml', 'details': details,
        }]},
    }
    apply_geomancy_review([], None, sections)
    apply_feedback(sections, {})
    assert not sections['geomancy-review']['entries']
    try:
        check_inventory(list(sections.values()), project)
    except ValueError as error:
        assert 'source inventory mismatch' in str(error)
        assert record['name'] in str(error)
        print('CONFIRMED: valid source-marked rejection is excluded by review compilation but rejected by publication inventory check:')
        print(error)
    else:
        raise AssertionError('The source-rejection inventory mismatch no longer reproduces')
