from unittest.mock import MagicMock, patch

from onetil_engine.acquisition.sunspots import SunspotSource

SAMPLE_CSV = (
    "2024;01;01;2024.001;120.5;12.3;25;1\n"
    "2024;01;02;2024.004;-1;-1;0;0\n"  # missing observation sentinel
    "2024;01;03;2024.007;118.0;10.1;22;1\n"
)


def _mock_response(body: str):
    response = MagicMock()
    response.read.return_value = body.encode("utf-8")
    response.__enter__.return_value = response
    response.__exit__.return_value = False
    return response


@patch("onetil_engine.acquisition.sunspots.urllib.request.urlopen")
def test_parses_rows_and_drops_missing_sentinel(mock_urlopen):
    mock_urlopen.return_value = _mock_response(SAMPLE_CSV)

    raw = SunspotSource().fetch()

    assert [o.date for o in raw.observations] == ["2024-01-01", "2024-01-03"]
    assert [o.value for o in raw.observations] == [120.5, 118.0]
    assert raw.provenance.frequency == "daily"
    assert raw.provenance.source_url.endswith("SN_d_tot_V2.0.csv")
