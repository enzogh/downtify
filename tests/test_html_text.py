"""``strip_html``: plain text from an HTML snippet (artist bios).

Came with the podcast tests upstream; Castify dropped podcasts but
still turns artist profiles into text with it.
"""

from __future__ import annotations

from downtify.metadata.html_text import strip_html


def test_strip_html_drops_tags_and_keeps_paragraph_breaks():
    assert strip_html('<p>Hello <b>world</b></p><p>Second</p>') == (
        'Hello world\n\nSecond'
    )


def test_strip_html_unescapes_entities_without_any_tags():
    assert strip_html('Rock &amp; Roll') == 'Rock & Roll'


def test_strip_html_of_empty_text_is_empty():
    assert not strip_html('')


def test_strip_html_survives_malformed_markup():
    # An unclosed tag shouldn't raise; a plain fallback is fine.
    assert 'broken' in strip_html('<p>broken<b>markup')
