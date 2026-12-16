"""Redirect retired public reviews and retain the extraction renderer for archives."""
from html import escape
import re
from urllib.parse import urlencode


INLINE = re.compile(r'\*\*(.+?)\*\*|\*([^*\n]+)\*|\[([^]\n]+)\]\(([^)\s]+)\)')
LIST = re.compile(r'^( *)- (.*)$')
ABILITY = re.compile(r'^(\*\*(.+?)\*\*(?: \([^)]+\))? — \*.+?\*\.)\s*(.*)$')
DOCUMENTS = ('elven-ability-review', 'elven-ability-reference')
PENDING_REVIEWS = 'index.html#section=geomancy-review'


def pending_review_redirect():
    """Use the same relative destination on hosted and portable copies."""
    return f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Pending reviews · ODnD</title>
  <meta http-equiv="refresh" content="0; url={PENDING_REVIEWS}">
  <link rel="canonical" href="{PENDING_REVIEWS}">
</head>
<body>
  <p><a href="{PENDING_REVIEWS}">Open Pending reviews</a></p>
  <script>location.replace("{PENDING_REVIEWS}");</script>
</body>
</html>
'''


def review_link(label, target):
    if target in {PENDING_REVIEWS, PENDING_REVIEWS + '&kind=abilities'}:
        return PENDING_REVIEWS
    if target.startswith('../data/monsters/'):
        return 'index.html#' + urlencode({'section': 'monsters', 'entry': label})
    if target in {name + '.md' for name in DOCUMENTS}:
        return PENDING_REVIEWS
    if re.fullmatch(r'#[a-zA-Z0-9_-]+', target):
        return target
    return None


def inline(text):
    parts, end = [], 0
    for match in INLINE.finditer(text):
        parts.append(escape(text[end:match.start()]))
        strong, emphasis, label, target = match.groups()
        if strong is not None:
            parts.append('<strong>' + inline(strong) + '</strong>')
        elif emphasis is not None:
            parts.append('<em>' + inline(emphasis) + '</em>')
        else:
            href = review_link(label, target)
            parts.append(f'<a href="{escape(href, quote=True)}">{inline(label)}</a>' if href else inline(label))
        end = match.end()
    parts.append(escape(text[end:]))
    return ''.join(parts)


def slug(value):
    return re.sub(r'[^a-z0-9 -]', '', value.lower()).replace(' ', '-')


def review_document_html(source, *, expandable=False):
    """Render the review documents' deliberately small Markdown vocabulary."""
    lines, result, used_ids = source.splitlines(), [], set()

    def identifier(value):
        base = slug(value) or 'section'
        candidate, suffix = base, 1
        while candidate in used_ids:
            suffix += 1
            candidate = base + '-' + str(suffix)
        used_ids.add(candidate)
        return candidate

    def render_list(start, indent):
        parts, index = [], start
        while index < len(lines):
            if not lines[index].strip():
                index += 1
                continue
            match = LIST.match(lines[index])
            if not match or len(match[1]) != indent:
                break
            text = match[2]
            index += 1
            following = index
            while following < len(lines) and not lines[following].strip():
                following += 1
            child = LIST.match(lines[following]) if following < len(lines) else None
            children = ''
            if child and len(child[1]) > indent:
                children, index = render_list(following, len(child[1]))
            ability = ABILITY.match(text) if expandable and indent == 0 else None
            if ability:
                summary, title, description = ability.groups()
                body = '<p>' + inline(description) + '</p>' if description else ''
                parts.append(f'<li class="review-item"><details class="review-ability" id="ability-{identifier(title)}">'
                             f'<summary>{inline(summary)}</summary>{body}{children}</details></li>')
            else:
                parts.append('<li>' + inline(text) + children + '</li>')
        return '<ul class="review-list">' + ''.join(parts) + '</ul>', index

    index = 0
    while index < len(lines):
        line = lines[index]
        if not line.strip():
            index += 1
            continue
        heading = re.match(r'^(#{1,3}) (.*)$', line)
        if heading:
            level, text = len(heading[1]), heading[2]
            result.append(f'<h{level} id="{identifier(text)}">{inline(text)}</h{level}>')
            index += 1
        elif LIST.match(line):
            block, index = render_list(index, len(LIST.match(line)[1]))
            result.append(block)
        else:
            paragraph = [line]
            index += 1
            while index < len(lines) and lines[index].strip() and not LIST.match(lines[index]) and not lines[index].startswith('#'):
                paragraph.append(lines[index])
                index += 1
            result.append('<p>' + inline(' '.join(paragraph)) + '</p>')
    return '\n'.join(result)
