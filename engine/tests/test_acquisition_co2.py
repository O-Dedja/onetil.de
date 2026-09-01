from unittest.mock import MagicMock, patch

from onetil_engine.acquisition.co2 import Co2Source

SAMPLE_TXT = """# comment header
# more comments
2024   1  2024.042   421.50   419.80    28    0.12    0.08
2024   2  2024.123   -99.99   -99.99    -1    -1.00   -1.00
2024   3  2024.208   422.10   420.10    30    0.10    0.07
"""


def _mock_response(body: str):
    response = MagicMock()
    response.read.return_value = body.encode("utf-8")
    response.__enter__.return_value = response
    response.__exit__.return_value = False
    return response


@patch("onetil_engine.acquisition.co2.urllib.request.urlopen")
def test_parses_rows_and_skips_comments_and_missing_sentinel(mock_urlopen):
    mock_urlopen.return_value = _mock_response(SAMPLE_TXT)

    raw = Co2Source().fetch()

    assert [o.date for o in raw.observations] == ["2024-01-01", "2024-03-01"]
    assert [o.value for o in raw.observations] == [421.50, 422.10]
    assert raw.provenance.units.startswith("ppm")
